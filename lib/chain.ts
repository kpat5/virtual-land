import { ethers } from "ethers";
import abi from "./PixelCity.json";
import { isOnline, network } from "./network";

const CHAIN_HEX = ethers.utils.hexValue(network.chainId);
const cityAddress = network.cityAddress || ethers.constants.AddressZero;

export type Billboard = { name: string; message: string; link: string };
export type PlotState = {
  /** Empty while the plot is for sale. */
  owner: string;
  kind: number;
  /** In ETH: what it costs now, or what its owner paid. */
  price: string;
  /** The current price of this kind, in percent of its usual one. */
  demand: number;
  billboard: Billboard;
  /** The city's owner hid the billboard. */
  hidden: boolean;
};
export type Wallet = {
  kind: "metamask" | "test";
  address: string;
  signer: ethers.Signer;
};

/**
 * Reads the blockchain without a wallet. Public addresses limit how much each
 * visitor may ask, so when one doesn't answer the next one is tried.
 */
function createReader() {
  const chain = { chainId: network.chainId, name: "city" };
  const [main, ...spares] = network.rpcUrls.map(
    (url) => new ethers.providers.StaticJsonRpcProvider({ url, timeout: 10000, throttleLimit: 1 }, chain)
  );
  const first = main.send.bind(main);
  main.send = async (method, params) => {
    try {
      return await first(method, params);
    } catch (err: any) {
      // An answer that refuses the request would be the same everywhere.
      const unanswered = ["SERVER_ERROR", "TIMEOUT"].includes(err?.code) || /rate limit/i.test(err?.message);
      if (!unanswered) throw err;
      for (const spare of spares) {
        try {
          return await spare.send(method, params);
        } catch (next: any) {
          if (!["SERVER_ERROR", "TIMEOUT"].includes(next?.code)) throw next;
        }
      }
      throw err;
    }
  };
  return main;
}

const reader = createReader();
const readContract = new ethers.Contract(cityAddress, abi, reader);

export const metaMask = () => (window as any).ethereum;

/** Text that isn't valid Unicode throws when it is read, so it counts as empty. */
function readText(billboard: any, field: keyof Billboard): string {
  try {
    return billboard[field];
  } catch {
    return "";
  }
}

const PAGE = 100;

/** The address that may hide billboards and revert sales. */
export async function loadCityOwner(): Promise<string> {
  // It never changes, so one answer is enough.
  cityOwner = cityOwner || (await readContract.city());
  return cityOwner;
}
let cityOwner = "";

/** The plot as one account sees it: hidden text is for its writer and the city's owner. */
export function seenBy(account: string, cityOwner: string, plot: PlotState): PlotState {
  if (!plot.hidden || (account && (account === cityOwner || account === plot.owner))) return plot;
  const billboard = { name: "Resident", message: "The city's owner hid this message.", link: "" };
  return { ...plot, billboard };
}

export async function loadPlots(): Promise<PlotState[]> {
  const count = (await readContract.plotCount()).toNumber();
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(count / PAGE) }, (_, i) =>
      readContract.getPlots(i * PAGE, Math.min(count, (i + 1) * PAGE))
    )
  );
  return pages.flat().map((plot: any) => ({
    owner: plot.owner === ethers.constants.AddressZero ? "" : plot.owner,
    kind: plot.kind.toNumber(),
    price: ethers.utils.formatEther(plot.price).replace(/\.0$/, ""),
    demand: plot.demand.toNumber(),
    billboard: {
      name: readText(plot.billboard, "name") || "Resident",
      message: readText(plot.billboard, "message"),
      link: readText(plot.billboard, "link"),
    },
    hidden: plot.hidden,
  }));
}

/**
 * The accounts that the Hardhat blockchain on this computer signs for itself.
 * The public test network has none.
 */
export async function testAccounts(): Promise<string[]> {
  if (isOnline) return [];
  const accounts = await reader.listAccounts();
  return accounts.slice(1, 3); // The first account is the city, which sells the plots.
}

export function testWallet(address: string): Wallet {
  return { kind: "test", address, signer: reader.getSigner(address) };
}

/** An error whose text is already written for the person using the app. */
const problem = (text: string) => Object.assign(new Error(text), { problem: text });

export const OFFLINE = !isOnline
  ? "The local blockchain isn't running. Start it with: npm run city"
  : network.cityAddress
  ? "The test network isn't answering right now. Please try again in a minute."
  : "The city isn't open yet. Please come back soon.";

/** Every object inside an error. Wallets and ethers wrap the real cause deeply. */
function layers(err: any, depth = 0): any[] {
  if (!err || typeof err !== "object" || depth > 6) return [];
  const inner = [err.error, err.data, err.originalError, err.cause];
  return [err, ...inner.flatMap((e) => layers(e, depth + 1))];
}
const hasCode = (err: any, ...codes: (string | number)[]) =>
  layers(err).some((layer) => codes.includes(layer.code));
const wasRejected = (err: any) => hasCode(err, 4001, "ACTION_REJECTED");

async function requireChain() {
  try {
    await reader.send("eth_chainId", []);
  } catch {
    throw problem(OFFLINE);
  }
}

async function switchNetwork() {
  const ethereum = metaMask();
  try {
    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: CHAIN_HEX }],
      });
    } catch (err: any) {
      if (!hasCode(err, 4902)) throw err;
      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: CHAIN_HEX,
            chainName: network.name,
            rpcUrls: network.rpcUrls,
            ...(network.explorerUrl && { blockExplorerUrls: [network.explorerUrl] }),
            nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    }
  } catch (err) {
    if (!wasRejected(err)) throw err;
    throw problem(`You declined the network change. The city needs MetaMask to use ${network.name}, a test network.`);
  }
}

/** MetaMask may know this chain id from another project, at another address. */
async function requireCity(provider: ethers.providers.Provider) {
  if ((await provider.getCode(cityAddress)) !== "0x") return;
  throw problem(
    `MetaMask can't find the city. Set the address (RPC URL) of its network ${network.chainId} to ${network.rpcUrls[0]}`
  );
}

export async function connectMetaMask(): Promise<Wallet> {
  const ethereum = metaMask();
  await requireChain();
  try {
    await ethereum.request({ method: "eth_requestAccounts" });
  } catch (err) {
    if (!wasRejected(err)) throw err;
    throw problem("You declined to connect MetaMask.");
  }
  await switchNetwork();
  const provider = new ethers.providers.Web3Provider(ethereum, "any");
  await requireCity(provider);
  const signer = provider.getSigner();
  return { kind: "metamask", address: await signer.getAddress(), signer };
}

const MORE_ETH = isOnline
  ? "The wallet menu links to free test ETH."
  : "Test wallets come with test ETH.";

/** Rounded up, so that it never reads as less than what is needed. */
const inEth = (wei: ethers.BigNumber) => {
  const step = ethers.utils.parseUnits("0.0001", 18);
  return ethers.utils.formatEther(wei.add(step).sub(1).div(step).mul(step)).replace(/\.0$/, "");
};

/**
 * Tries a transaction without sending it. The blockchain itself names the exact
 * reason for a refusal, where MetaMask often only reports an internal error.
 */
async function rehearse(address: string, method: string, args: unknown[], value: ethers.BigNumber) {
  const balance = await reader.getBalance(address);
  const tooPoor = (needed: ethers.BigNumber) =>
    problem(
      `This wallet has ${ethers.utils.formatEther(balance.div(1e12).mul(1e12)).replace(/\.0$/, "")} test ETH and needs about ${inEth(needed)}. ` +
        `Real ETH doesn't count here. ${MORE_ETH}`
    );
  if (balance.lt(value)) throw tooPoor(value);
  const overrides = { from: address, value };
  await readContract.callStatic[method](...args, overrides);
  const [gas, gasPrice] = await Promise.all([
    readContract.estimateGas[method](...args, overrides),
    reader.getGasPrice(),
  ]);
  const needed = value.add(gas.mul(gasPrice));
  if (balance.lt(needed)) throw tooPoor(needed);
}

async function send(wallet: Wallet, method: string, args: unknown[], value = ethers.constants.Zero) {
  await requireChain();
  if (wallet.kind === "metamask") {
    const accounts: string[] = await metaMask().request({ method: "eth_accounts" });
    if (accounts[0]?.toLowerCase() !== wallet.address.toLowerCase()) {
      throw problem("MetaMask is locked or uses another account. Unlock it and connect again.");
    }
    // The person may have changed network in MetaMask since connecting.
    await switchNetwork();
    await requireCity(wallet.signer.provider!);
  }
  await rehearse(wallet.address, method, args, value);
  const contract = new ethers.Contract(cityAddress, abi, wallet.signer);
  const tx = await contract[method](...args, { value });
  try {
    await tx.wait();
    // The address that the app reads from may be a moment behind the wallet's.
    await reader.waitForTransaction(tx.hash, 1, 20000).catch(() => undefined);
  } catch (err: any) {
    // Speeding a transaction up in MetaMask replaces it with an equal one.
    if (err?.code === "TRANSACTION_REPLACED") {
      if (!err.cancelled && err.receipt?.status === 1) return;
      if (err.cancelled) throw problem("You cancelled the transaction in MetaMask. Nothing was changed.");
    }
    if (!err?.receipt) throw err;
    throw problem("The blockchain refused the transaction. The plot or its price may have just changed.");
  }
}

export const buyPlot = (wallet: Wallet, id: number, price: string, { name, message, link }: Billboard) =>
  send(wallet, "buy", [id, name, message, link], ethers.utils.parseEther(price));

export const saveBillboard = (wallet: Wallet, id: number, { name, message, link }: Billboard) =>
  send(wallet, "setBillboard", [id, name, message, link]);

/* Only the city's owner can do these two. The contract refuses anyone else. */
export const setHidden = (wallet: Wallet, id: number, hidden: boolean) =>
  send(wallet, "setHidden", [id, hidden]);

export const revertSale = (wallet: Wallet, id: number) => send(wallet, "revertSale", [id]);

/* The contract checks the same limits. */
export const NAME_MAX = 20;
export const MESSAGE_MIN = 21;
export const MESSAGE_MAX = 100;
const LINK_MAX = 100;

/** Counts an accented letter or a simple emoji as one, like the contract. */
export const lengthOf = (text: string) => Array.from(text).length;

export const tidy = (text: string) => text.trim().replace(/\s+/g, " ");

/** The full https address, "" for no link, or undefined if it can't be used. */
export function cleanLink(text: string): string | undefined {
  const link = text.trim();
  if (!link) return "";
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(link) ? link : `https://${link}`);
    const usable = url.protocol === "https:" && url.hostname.includes(".") && url.href.length <= LINK_MAX;
    return usable ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function explainError(err: any): string {
  if (err?.problem) return err.problem;
  if (wasRejected(err)) return "You cancelled the request in your wallet. Nothing was changed.";
  if (hasCode(err, -32002)) return "MetaMask already has a request open. Click its icon to answer it.";
  if (hasCode(err, 4100)) return "MetaMask hasn't allowed this account here. Connect it again.";

  const messages = layers(err)
    .flatMap(({ reason, message }) => [reason, message])
    .filter((text): text is string => typeof text === "string");
  const text = messages.join("\n");
  const refusal = layers(err).find((l) => l.code === "CALL_EXCEPTION" && l.errorName === "Error");
  if (refusal?.reason) return refusal.reason;
  const reason = /reverted with reason string (['"])(.+?)\1|execution reverted: ([^"\n]+)/.exec(text);
  if (reason) return (reason[2] || reason[3]).trim();
  if (/nonce/i.test(text)) {
    return "MetaMask's count of your transactions is out of step. In its settings, under Developer tools or Advanced, clear the activity and nonce data. Then try again.";
  }
  if (/insufficient funds|doesn't have enough funds/i.test(text)) {
    return `This wallet doesn't have enough test ETH. ${MORE_ETH}`;
  }
  if (hasCode(err, 4900, 4901) || /could not detect network|failed to fetch|missing response/i.test(text)) {
    return `MetaMask can't reach ${network.name}. ${
      isOnline ? "Please try again in a minute." : "Check that npm run city is running, then try again."
    }`;
  }
  // Better the wallet's own words than none. The innermost say the most.
  const own = messages.filter((m) => !/internal json-rpc error|internal error/i.test(m)).pop();
  if (!own) return "The wallet reported an error without a reason. Please try again.";
  return `The wallet answered: ${own.length > 160 ? `${own.slice(0, 160)}...` : own}`;
}

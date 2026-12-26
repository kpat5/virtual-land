import { ethers } from "ethers";
import artifact from "../artifacts/contracts/PixelCity.sol/PixelCity.json";
import { cityAddress, rpcUrl } from "../config";

const CHAIN_ID = 31337;
const CHAIN_HEX = "0x7a69";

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
};
export type Wallet = {
  kind: "metamask" | "test";
  address: string;
  signer: ethers.Signer;
};

const local = new ethers.providers.StaticJsonRpcProvider(rpcUrl, {
  chainId: CHAIN_ID,
  name: "local",
});
const readContract = new ethers.Contract(cityAddress, artifact.abi, local);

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
  }));
}

/**
 * The accounts that the Hardhat blockchain on this computer signs for itself.
 * Any other network answers with none, so there are no test wallets there.
 */
export async function testAccounts(): Promise<string[]> {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(rpcUrl)) return [];
  const accounts = await local.listAccounts();
  return accounts.slice(1, 3); // The first account is the city, which sells the plots.
}

export function testWallet(address: string): Wallet {
  return { kind: "test", address, signer: local.getSigner(address) };
}

async function switchToLocalNetwork() {
  const ethereum = metaMask();
  try {
    await ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: CHAIN_HEX }],
    });
  } catch (err: any) {
    const code = err?.data?.originalError?.code ?? err?.code;
    if (code !== 4902) throw err;
    await ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: CHAIN_HEX,
          chainName: "Virtual Land (local)",
          rpcUrls: [rpcUrl],
          nativeCurrency: { name: "Test Ether", symbol: "ETH", decimals: 18 },
        },
      ],
    });
  }
}

export async function connectMetaMask(): Promise<Wallet> {
  const ethereum = metaMask();
  await ethereum.request({ method: "eth_requestAccounts" });
  await switchToLocalNetwork();
  const signer = new ethers.providers.Web3Provider(ethereum, "any").getSigner();
  return { kind: "metamask", address: await signer.getAddress(), signer };
}

async function send(wallet: Wallet, method: string, ...args: unknown[]) {
  // The person may have changed network in MetaMask since connecting.
  if (wallet.kind === "metamask") await switchToLocalNetwork();
  const contract = new ethers.Contract(cityAddress, artifact.abi, wallet.signer);
  const tx = await contract[method](...args);
  await tx.wait();
}

export const buyPlot = (wallet: Wallet, id: number, price: string, { name, message, link }: Billboard) =>
  send(wallet, "buy", id, name, message, link, { value: ethers.utils.parseEther(price) });

export const saveBillboard = (wallet: Wallet, id: number, { name, message, link }: Billboard) =>
  send(wallet, "setBillboard", id, name, message, link);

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
  if (err?.code === "ACTION_REJECTED" || err?.code === 4001) {
    return "You cancelled the request in your wallet.";
  }
  if (err?.code === -32002) {
    return "MetaMask already has a request open. Check its window.";
  }
  const text = [
    err?.reason,
    err?.error?.message,
    err?.error?.error?.message,
    err?.data?.message,
    err?.message,
  ].join(" ");
  const reason = /reverted with reason string '([^']+)'|execution reverted: ([^"]+)/.exec(text);
  if (reason) return (reason[1] || reason[2]).trim();
  if (/insufficient funds|doesn't have enough funds/i.test(text)) {
    return "This wallet doesn't have enough test ETH.";
  }
  if (/could not detect network|failed to fetch|missing response/i.test(text)) {
    return "The local blockchain isn't running. Start it with: npm run city";
  }
  return "That didn't go through. Please try again.";
}

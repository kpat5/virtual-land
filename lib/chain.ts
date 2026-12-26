import { ethers } from "ethers";
import landAbi from "../artifacts/contracts/BuyLand.sol/BuyLand.json";
import { landAddress, rpcUrl } from "../config";

export const NOBODY = ethers.constants.AddressZero;
const CHAIN_ID = 31337;
const CHAIN_HEX = "0x7a69";

export type PlotState = { owner: string; price: string; forSale: boolean };
export type Wallet = {
  kind: "metamask" | "test";
  address: string;
  signer: ethers.Signer;
};

const local = new ethers.providers.StaticJsonRpcProvider(rpcUrl, {
  chainId: CHAIN_ID,
  name: "local",
});
const readContract = new ethers.Contract(landAddress, landAbi.abi, local);

export const metaMask = () => (window as any).ethereum;

export async function loadPlots(ids: string[]): Promise<PlotState[]> {
  return Promise.all(
    ids.map(async (id) => {
      const plot = await readContract.getPlot(id);
      return {
        owner: plot.plotOwner,
        price: ethers.utils.formatEther(plot.price).replace(/\.0$/, ""),
        forSale: plot.forSale,
      };
    })
  );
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
  const contract = new ethers.Contract(landAddress, landAbi.abi, wallet.signer);
  const tx = await contract[method](...args);
  await tx.wait();
}

export const buyPlot = (wallet: Wallet, id: string, price: string) =>
  send(wallet, "buy", id, { value: ethers.utils.parseEther(price) });

export const listPlot = (wallet: Wallet, id: string, price: string) =>
  send(wallet, "setPrice", id, ethers.utils.parseEther(price));

export const cancelSale = (wallet: Wallet, id: string) =>
  send(wallet, "cancelSale", id);

/** A price the contract will accept: above zero, with at most 18 decimals. */
export function isValidPrice(price: string) {
  try {
    return ethers.utils.parseEther(price.trim()).gt(0);
  } catch {
    return false;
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

import { cityAddress, rpcUrl } from "../config";
import online from "../online.json";

export type Network = {
  chainId: number;
  name: string;
  /** The first one that answers is used. */
  rpcUrls: string[];
  explorerUrl?: string;
  /** Where visitors get free test ETH. */
  faucetUrl?: string;
  /** Empty until the contract is deployed. */
  cityAddress: string;
};

const local: Network = {
  chainId: 31337,
  name: "Virtual Land (local)",
  rpcUrls: [rpcUrl],
  cityAddress,
};

/** The published site uses the public test network. `next dev` uses this computer's. */
export const isOnline =
  (process.env.NEXT_PUBLIC_NETWORK ||
    (process.env.NODE_ENV === "production" ? "online" : "local")) === "online";

export const network: Network = isOnline ? online : local;

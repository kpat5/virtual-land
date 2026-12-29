import { useState } from "react";
import { shortAddress } from "./PlotCard";
import { network } from "../lib/network";
import styles from "../styles/City.module.css";

type Props = {
  account: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  testAccounts: string[];
  onMetaMask: () => Promise<void>;
  onTestWallet: (address: string) => void;
  onDisconnect: () => void;
};

export default function WalletMenu(props: Props) {
  const { account, open, setOpen, testAccounts } = props;
  const [connecting, setConnecting] = useState(false);

  return (
    <div className={styles.wallet}>
      <button
        className={styles.walletButton}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {account ? shortAddress(account) : "Connect wallet"}
      </button>
      {open && (
        <div className={styles.menu}>
          <button
            disabled={connecting}
            onClick={async () => {
              setConnecting(true);
              await props.onMetaMask();
              setConnecting(false);
            }}
          >
            {connecting ? "Check MetaMask..." : "MetaMask"}
          </button>
          {testAccounts.map((address, i) => (
            <button
              key={address}
              aria-pressed={address === account}
              onClick={() => props.onTestWallet(address)}
            >
              Test wallet {i + 1}
              <small>{shortAddress(address)}</small>
            </button>
          ))}
          {network.faucetUrl && (
            <p>
              The city runs on {network.name}, a test network. It uses no real money.{" "}
              <a href={network.faucetUrl} target="_blank" rel="noopener noreferrer">
                Get free test ETH
              </a>
            </p>
          )}
          {account && <button onClick={props.onDisconnect}>Disconnect</button>}
        </div>
      )}
    </div>
  );
}

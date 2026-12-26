import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import CityScene from "../components/CityScene";
import PlotCard from "../components/PlotCard";
import Toast, { ToastMessage, ToastType } from "../components/Toast";
import WalletMenu from "../components/WalletMenu";
import {
  buyPlot,
  cancelSale,
  connectMetaMask,
  explainError,
  listPlot,
  loadPlots,
  metaMask,
  PlotState,
  testAccounts,
  testWallet,
  Wallet,
} from "../lib/chain";
import { Mood, MOODS, Sign } from "../lib/city";
import styles from "../styles/City.module.css";
import data from "../data.json";

const IDS = data.map((plot) => plot.id);
const POSITIONS = data.map((plot) => plot.position);
const REFRESH_MS = 5000;

function signFor(plot: PlotState, account: string): Sign {
  if (plot.owner === account) {
    return { word: plot.forSale ? "LISTED" : "MINE", color: "#ffd166", ink: "#2b2140" };
  }
  return plot.forSale
    ? { word: "SALE", color: "#e8503a", ink: "#ffffff" }
    : { word: "SOLD", color: "#3a3350", ink: "#ffffff" };
}

function summary(plot: PlotState | undefined, account: string) {
  if (!plot) return "...";
  if (plot.owner === account) return plot.forSale ? `Yours, ${plot.price} ETH` : "Yours";
  return plot.forSale ? `${plot.price} ETH` : "Owned";
}

export default function Home() {
  const [plots, setPlots] = useState<PlotState[]>([]);
  const [offline, setOffline] = useState(false);
  const [wallet, setWallet] = useState<Wallet>();
  const [accounts, setAccounts] = useState<string[]>([]);
  const [walletOpen, setWalletOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [mood, setMood] = useState<Mood>("Sunset");
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const account = wallet?.address ?? "";

  const notify = useCallback((message: string, type: ToastType = "info") => {
    setToasts((prev) => [...prev.slice(-2), { id: Date.now() + Math.random(), message, type }]);
  }, []);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Only the newest answer counts, so a slow read can't undo a purchase.
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const [nextPlots, nextAccounts] = await Promise.all([loadPlots(IDS), testAccounts()]);
      if (request !== latest.current) return;
      setPlots(nextPlots);
      setAccounts(nextAccounts);
      setOffline(false);
    } catch {
      if (request !== latest.current) return;
      setPlots([]);
      setAccounts([]);
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  // Follow the account chosen in MetaMask.
  const usesMetaMask = wallet?.kind === "metamask";
  useEffect(() => {
    const ethereum = metaMask();
    if (!usesMetaMask || !ethereum?.on) return;
    const onAccounts = async (next: string[]) => {
      if (!next.length) return setWallet(undefined);
      try {
        setWallet(await connectMetaMask());
      } catch {
        setWallet(undefined);
      }
    };
    ethereum.on("accountsChanged", onAccounts);
    return () => ethereum.removeListener?.("accountsChanged", onAccounts);
  }, [usesMetaMask]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelected(-1);
      setWalletOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (index: number) => {
    setSelected(index);
    setWalletOpen(false);
  };

  const chooseMetaMask = async () => {
    if (!metaMask()) {
      notify("MetaMask isn't installed in this browser. You can use a test wallet instead.", "error");
      return;
    }
    try {
      setWallet(await connectMetaMask());
      setWalletOpen(false);
      notify("MetaMask connected", "success");
    } catch (err) {
      console.error(err);
      notify(explainError(err), "error");
    }
  };

  const transact = async (action: (wallet: Wallet) => Promise<void>, done: string) => {
    if (!wallet) return;
    setBusy(true);
    try {
      await action(wallet);
      notify(done, "success");
    } catch (err) {
      console.error(err);
      notify(explainError(err), "error");
    }
    await refresh();
    setBusy(false);
  };

  const info = data[selected];
  const plot = plots[selected];

  return (
    <>
      <Head>
        <title>Virtual Land</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <main className={styles.page}>
        <CityScene
          positions={POSITIONS}
          signs={plots.map((p) => signFor(p, account))}
          mood={mood}
          selected={selected}
          onPick={pick}
        />

        <header className={styles.header}>
          <h1>Virtual Land</h1>
          <WalletMenu
            account={account}
            open={walletOpen}
            setOpen={setWalletOpen}
            testAccounts={accounts}
            onMetaMask={chooseMetaMask}
            onTestWallet={(address) => {
              setWallet(testWallet(address));
              setWalletOpen(false);
              notify("Test wallet connected", "success");
            }}
            onDisconnect={() => {
              setWallet(undefined);
              setWalletOpen(false);
            }}
          />
        </header>

        <div className={styles.moods} role="group" aria-label="Time of day">
          {MOODS.map((name) => (
            <button key={name} aria-pressed={name === mood} onClick={() => setMood(name)}>
              {name}
            </button>
          ))}
        </div>

        {info && !walletOpen && (
          <PlotCard
            key={info.id}
            id={info.id}
            name={info.name}
            size={info.dimension}
            plot={plot}
            account={account}
            busy={busy}
            onClose={() => setSelected(-1)}
            onConnect={() => setWalletOpen(true)}
            onBuy={() =>
              transact((w) => buyPlot(w, info.id, plot.price), `${info.name} is yours`)
            }
            onList={(price) =>
              transact((w) => listPlot(w, info.id, price), `${info.name} listed for ${price} ETH`)
            }
            onCancelSale={() =>
              transact((w) => cancelSale(w, info.id), `${info.name} is off sale`)
            }
          />
        )}

        <nav className={`${styles.plots} ${info ? styles.cardOpen : ""}`} aria-label="Plots">
          {data.map((item, i) => (
            <button
              key={item.id}
              aria-pressed={i === selected}
              onClick={() => pick(i === selected ? -1 : i)}
            >
              {item.name}
              <small>{summary(plots[i], account)}</small>
            </button>
          ))}
        </nav>

        <p className={styles.note}>
          {offline
            ? "The local blockchain isn't running. Start it with: npm run city"
            : "Drag to turn the city, scroll to zoom, and click a plot for its details."}
        </p>
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </main>
    </>
  );
}

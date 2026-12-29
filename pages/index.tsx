import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import CityScene from "../components/CityScene";
import PlotCard from "../components/PlotCard";
import Toast, { ToastMessage, ToastType } from "../components/Toast";
import WalletMenu from "../components/WalletMenu";
import {
  buyPlot,
  connectMetaMask,
  explainError,
  loadCityOwner,
  loadPlots,
  metaMask,
  OFFLINE,
  PlotState,
  revertSale,
  saveBillboard,
  seenBy,
  setHidden,
  testAccounts,
  testWallet,
  Wallet,
} from "../lib/chain";
import { KINDS } from "../lib/catalog";
import { isOnline } from "../lib/network";
import { CityPlot, Mood, MOODS } from "../lib/city";
import styles from "../styles/City.module.css";

// The public test network limits how often each visitor may ask.
const REFRESH_MS = isOnline ? 15000 : 5000;
const LISTS = ["For sale", "Residents"] as const;

const toCityPlot = ({ kind, owner, price, billboard }: PlotState, account: string): CityPlot =>
  owner
    ? { kind, board: { name: billboard.name, message: billboard.message, mine: owner === account } }
    : { kind, price };

export default function Home() {
  const [allPlots, setPlots] = useState<PlotState[]>([]);
  const [cityOwner, setCityOwner] = useState("");
  const [offline, setOffline] = useState(false);
  const [wallet, setWallet] = useState<Wallet>();
  const [accounts, setAccounts] = useState<string[]>([]);
  const [walletOpen, setWalletOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [mood, setMood] = useState<Mood>("Sunset");
  const [list, setList] = useState<typeof LISTS[number]>("For sale");
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const account = wallet?.address ?? "";
  const plots = allPlots.map((p) => seenBy(account, cityOwner, p));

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
      const [nextPlots, nextAccounts, nextOwner] = await Promise.all([
        loadPlots(),
        testAccounts(),
        loadCityOwner(),
      ]);
      if (request !== latest.current) return;
      setPlots(nextPlots);
      setAccounts(nextAccounts);
      setCityOwner(nextOwner);
      setOffline(false);
    } catch {
      if (request !== latest.current) return;
      setAccounts([]);
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => !document.hidden && refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  // Follow the account chosen in MetaMask.
  const usesMetaMask = wallet?.kind === "metamask";
  useEffect(() => {
    const ethereum = metaMask();
    if (!usesMetaMask || !ethereum?.on) return;
    const onAccounts = async (next: string[]) => {
      if (!next.length) {
        setWallet(undefined);
        return notify("MetaMask is locked or disconnected. Connect it again to buy.");
      }
      try {
        setWallet(await connectMetaMask());
      } catch (err) {
        console.error(err);
        setWallet(undefined);
        notify(explainError(err), "error");
      }
    };
    ethereum.on("accountsChanged", onAccounts);
    return () => ethereum.removeListener?.("accountsChanged", onAccounts);
  }, [usesMetaMask, notify]);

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
      notify(isOnline
          ? "MetaMask isn't in this browser. Get it at metamask.io. On a phone, open this page inside the MetaMask app."
          : "MetaMask isn't installed in this browser. You can use a test wallet instead.", "error");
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
    if (!wallet) return false;
    setBusy(true);
    let worked = true;
    try {
      await action(wallet);
      notify(done, "success");
    } catch (err) {
      console.error(err);
      notify(explainError(err), "error");
      worked = false;
    }
    await refresh();
    setBusy(false);
    return worked;
  };

  const plot = plots[selected];
  const own = account ? plots.findIndex((p) => p.owner === account) : -1;
  const listed = plots
    .map((item, id) => ({ ...item, id }))
    .filter((item) => !!item.owner === (list === "Residents"));
  if (list === "Residents") listed.reverse();

  return (
    <>
      <Head>
        <title>Virtual Land</title>
        <meta
          name="description"
          content="A pixel city guestbook. Claim a building with free test ETH and leave a message on its billboard."
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <main className={styles.page}>
        <CityScene
          plots={plots.map((p) => toCityPlot(p, account))}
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

        {plot && !walletOpen && (
          <PlotCard
            key={`${selected} ${plot.owner}`}
            id={selected}
            plot={plot}
            account={account}
            isCityOwner={!!account && account === cityOwner}
            ownPlot={plots[own] && KINDS[plots[own].kind].name}
            busy={busy}
            onClose={() => setSelected(-1)}
            onConnect={() => setWalletOpen(true)}
            onBuy={(billboard) =>
              transact(
                (w) => buyPlot(w, selected, plot.price, billboard),
                `${KINDS[plot.kind].name} is yours. A new plot has opened`
              )
            }
            onSave={(billboard) =>
              transact((w) => saveBillboard(w, selected, billboard), "Your billboard is updated")
            }
            onVisitOwn={() => pick(own)}
            onHide={(hidden) =>
              transact(
                (w) => setHidden(w, selected, hidden),
                hidden ? "The billboard is hidden from visitors" : "Everyone can see the billboard again"
              )
            }
            onRevert={() =>
              transact((w) => revertSale(w, selected), `${KINDS[plot.kind].name} is for sale again`)
            }
          />
        )}

        <nav className={`${styles.plots} ${plot ? styles.cardOpen : ""}`} aria-label="Plots">
          <div className={styles.lists} role="group" aria-label="Which plots to list">
            {LISTS.map((name) => (
              <button key={name} aria-pressed={name === list} onClick={() => setList(name)}>
                {name}
              </button>
            ))}
          </div>
          <div className={styles.strip}>
            {listed.map(({ id, kind, owner, price, billboard }) => (
              <button
                key={id}
                aria-pressed={id === selected}
                onClick={() => pick(id === selected ? -1 : id)}
              >
                {owner ? billboard.name : KINDS[kind].name}
                <small>{owner ? KINDS[kind].name : `${price} ETH`}</small>
              </button>
            ))}
            {!listed.length && list === "Residents" && <p>Nobody lives here yet.</p>}
          </div>
        </nav>

        <p className={styles.note}>
          {offline ? (
            OFFLINE
          ) : (
            <>
              <span className={styles.mouse}>
                Drag to turn, scroll to zoom, right-drag to move. Click a plot to visit it.
              </span>
              <span className={styles.touch}>Drag to turn, pinch to zoom, tap a plot.</span>
            </>
          )}
        </p>
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </main>
    </>
  );
}

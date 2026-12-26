import { useState } from "react";
import { isValidPrice, NOBODY, PlotState } from "../lib/chain";
import styles from "../styles/City.module.css";

type Props = {
  id: string;
  name: string;
  size: number[];
  /** Missing while the blockchain can't be reached. */
  plot?: PlotState;
  account: string;
  busy: boolean;
  onClose: () => void;
  onConnect: () => void;
  onBuy: () => void;
  onList: (price: string) => void;
  onCancelSale: () => void;
};

export const shortAddress = (address: string) =>
  `${address.slice(0, 6)}...${address.slice(-4)}`;

export default function PlotCard(props: Props) {
  const { id, name, size, plot, account, busy } = props;
  const [price, setPrice] = useState("2");
  const mine = !!plot && plot.owner === account;

  const owner = !plot
    ? "Unknown"
    : mine
    ? "You"
    : plot.owner === NOBODY
    ? "Nobody yet"
    : shortAddress(plot.owner);

  return (
    <section className={styles.card} aria-label={name}>
      <button className={styles.close} onClick={props.onClose} aria-label="Close">
        x
      </button>
      <h2>{name}</h2>
      <p>Plot {id}</p>
      <dl>
        <dt>Owner</dt>
        <dd title={plot && plot.owner !== NOBODY ? plot.owner : undefined}>{owner}</dd>
        <dt>Price</dt>
        <dd>{!plot ? "Unknown" : plot.forSale ? `${plot.price} ETH` : "Not for sale"}</dd>
        <dt>Size</dt>
        <dd>{size.join(" x ")}</dd>
      </dl>

      {!plot && <p>Waiting for the local blockchain.</p>}

      {plot && !mine && plot.forSale && (
        <button
          className={styles.primary}
          disabled={busy}
          onClick={account ? props.onBuy : props.onConnect}
        >
          {busy ? "Confirming..." : account ? `Buy for ${plot.price} ETH` : "Connect wallet to buy"}
        </button>
      )}
      {plot && !mine && !plot.forSale && <p>The owner has not listed this plot.</p>}

      {plot && mine && plot.forSale && (
        <button className={styles.primary} disabled={busy} onClick={props.onCancelSale}>
          {busy ? "Confirming..." : "Take off sale"}
        </button>
      )}
      {plot && mine && !plot.forSale && (
        <form
          className={styles.sell}
          onSubmit={(e) => {
            e.preventDefault();
            props.onList(price.trim());
          }}
        >
          <label>
            Price in ETH
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <button className={styles.primary} disabled={busy || !isValidPrice(price)}>
            {busy ? "Confirming..." : "Sell"}
          </button>
        </form>
      )}
    </section>
  );
}

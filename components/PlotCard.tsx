import { useState } from "react";
import BillboardForm from "./BillboardForm";
import { Billboard, cleanLink, PlotState } from "../lib/chain";
import { isLandmark, KINDS } from "../lib/catalog";
import styles from "../styles/City.module.css";

type Props = {
  id: number;
  plot: PlotState;
  account: string;
  busy: boolean;
  onClose: () => void;
  onConnect: () => void;
  onBuy: (billboard: Billboard) => void;
  /** Answers whether the new text was saved. */
  onSave: (billboard: Billboard) => Promise<boolean>;
};

export const shortAddress = (address: string) =>
  `${address.slice(0, 6)}...${address.slice(-4)}`;

function trend(demand: number) {
  if (demand === 100) return "Usual price";
  return demand > 100 ? `Up ${demand - 100}%` : `Down ${100 - demand}%`;
}

export default function PlotCard(props: Props) {
  const { id, plot, account, busy } = props;
  const [editing, setEditing] = useState(false);
  const { name, about } = KINDS[plot.kind];
  const { billboard } = plot;
  const mine = !!plot.owner && plot.owner === account;
  // Anyone can write a link on the chain, so check it again before using it.
  const link = cleanLink(billboard.link);

  return (
    <section className={styles.card} aria-label={`${name}, plot ${id}`}>
      <button className={styles.close} onClick={props.onClose} aria-label="Close">
        x
      </button>
      <h2>{name}</h2>
      <p>
        Plot {id}
        {isLandmark(plot.kind) && ", landmark"}
      </p>
      {!plot.owner && <p>{about}</p>}

      {plot.owner && !editing && (
        <blockquote className={styles.billboard}>
          <strong>{billboard.name}</strong>
          <p>{billboard.message}</p>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer nofollow ugc">
              {link.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")}
            </a>
          )}
        </blockquote>
      )}

      {!editing && (
        <dl>
          {plot.owner ? (
            <>
              <dt>Owner</dt>
              <dd title={plot.owner}>{mine ? "You" : shortAddress(plot.owner)}</dd>
              <dt>Bought for</dt>
              <dd>{plot.price} ETH</dd>
            </>
          ) : (
            <>
              <dt>Price</dt>
              <dd>{plot.price} ETH</dd>
              <dt>Demand</dt>
              <dd>{trend(plot.demand)}</dd>
            </>
          )}
        </dl>
      )}

      {!plot.owner && !account && (
        <button className={styles.primary} onClick={props.onConnect}>
          Connect wallet to buy
        </button>
      )}
      {!plot.owner && account && (
        <BillboardForm action={`Buy for ${plot.price} ETH`} busy={busy} onSubmit={props.onBuy} />
      )}
      {mine && !editing && (
        <button className={styles.primary} onClick={() => setEditing(true)}>
          Edit billboard
        </button>
      )}
      {mine && editing && (
        <BillboardForm
          start={billboard}
          action="Save billboard"
          busy={busy}
          onSubmit={async (next) => {
            if (await props.onSave(next)) setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </section>
  );
}

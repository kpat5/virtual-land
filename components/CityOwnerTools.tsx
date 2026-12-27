import { useState } from "react";
import styles from "../styles/City.module.css";

type Props = {
  hidden: boolean;
  resident: string;
  busy: boolean;
  onHide: (hidden: boolean) => void;
  onRevert: () => void;
};

/** What the city's owner can do with a plot that someone bought. */
export default function CityOwnerTools({ hidden, resident, busy, onHide, onRevert }: Props) {
  const [asking, setAsking] = useState(false);

  return (
    <div className={styles.ownerTools} role="group" aria-label="City owner">
      {asking ? (
        <>
          <p>
            Revert this sale? {resident} loses the plot and its billboard, and gets no refund. This
            can&apos;t be undone.
          </p>
          <button className={styles.primary} disabled={busy} onClick={onRevert}>
            {busy ? "Confirming..." : "Revert without refund"}
          </button>
          <button disabled={busy} onClick={() => setAsking(false)}>
            Keep the sale
          </button>
        </>
      ) : (
        <>
          <p>You own the city</p>
          <button disabled={busy} onClick={() => onHide(!hidden)}>
            {busy ? "Confirming..." : hidden ? "Show billboard" : "Hide billboard"}
          </button>
          <button disabled={busy} onClick={() => setAsking(true)}>
            Revert sale
          </button>
        </>
      )}
    </div>
  );
}

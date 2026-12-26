import { useState } from "react";
import {
  Billboard,
  cleanLink,
  lengthOf,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MAX,
  tidy,
} from "../lib/chain";
import styles from "../styles/City.module.css";

type Props = {
  start?: Billboard;
  action: string;
  busy: boolean;
  onSubmit: (billboard: Billboard) => void;
  onCancel?: () => void;
};

export default function BillboardForm({ start, action, busy, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(start?.name ?? "");
  const [message, setMessage] = useState(start?.message ?? "");
  const [link, setLink] = useState(start?.link ?? "");
  const [tried, setTried] = useState(false);

  const nameLength = lengthOf(tidy(name));
  const messageLength = lengthOf(tidy(message));
  const address = cleanLink(link);
  const problems = {
    name: !nameLength
      ? "Add your name."
      : nameLength > NAME_MAX
      ? `Use at most ${NAME_MAX} characters.`
      : "",
    message:
      messageLength < MESSAGE_MIN
        ? `Write ${MESSAGE_MIN - messageLength} more character${messageLength === MESSAGE_MIN - 1 ? "" : "s"}.`
        : messageLength > MESSAGE_MAX
        ? `Remove ${messageLength - MESSAGE_MAX}.`
        : "",
    link: address === undefined ? "Use a web address that starts with https://" : "",
  };

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (problems.name || problems.message || address === undefined) return;
        onSubmit({ name: tidy(name), message: tidy(message), link: address });
      }}
    >
      <label>
        Your name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={tried && !!problems.name}
          aria-describedby="name-help"
        />
      </label>
      <small id="name-help">{tried && problems.name}</small>
      <label>
        Billboard message
        <textarea
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={tried && !!problems.message}
          aria-describedby="message-help"
        />
      </label>
      <small id="message-help">
        {(tried || messageLength > 0) && problems.message
          ? problems.message
          : messageLength
          ? `${messageLength} of ${MESSAGE_MAX} characters`
          : "More than 20 characters"}
      </small>
      <label>
        Link (optional)
        <input
          inputMode="url"
          placeholder="https://"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          aria-invalid={tried && !!problems.link}
          aria-describedby="link-help"
        />
      </label>
      <small id="link-help">{tried && problems.link}</small>
      <button className={styles.primary} disabled={busy}>
        {busy ? "Confirming..." : action}
      </button>
      {onCancel && (
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  );
}

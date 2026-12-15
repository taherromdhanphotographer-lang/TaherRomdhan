"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { createClientAction, deleteClientAction, resetClientCodeAction, type FormResult } from "@/app/admin/actions";
import { SITE } from "@/lib/content";
import { formatDate, initials, type Client } from "@/lib/dashboard";
import DashDialog from "./DashDialog";
import styles from "./Dash.module.css";
import local from "./ClientsManager.module.css";

type ClientRow = Client & { works: number };

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function ClientsManager({ clients }: { clients: ClientRow[] }) {
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<ClientRow | null>(null);
  const [removing, setRemoving] = useState<ClientRow | null>(null);

  const workTotal = clients.reduce((total, client) => total + client.works, 0);

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Clients</h1>
          <p className={styles.sub}>
            The people you work for. Each client signs in with their email and a private access code, and sees only their own works.
            {clients.length > 0 && ` ${plural(clients.length, "client")} · ${plural(workTotal, "work")}.`}
          </p>
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setAdding(true)}>
          Add client
        </button>
      </header>

      {clients.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No clients yet</p>
          <p className={styles.emptyText}>Add a client to give them a private access code. Their works then appear in their own area once you create them.</p>
        </div>
      ) : (
        <ul className={`${styles.card} ${local.list}`}>
          {clients.map((client) => (
            <li key={client.id} className={local.row}>
              <span className={styles.avatar} aria-hidden="true">
                {initials(client.name)}
              </span>

              <div className={local.text}>
                <h2 className={local.name}>{client.name}</h2>
                <p className={local.meta}>
                  {client.company && <span>{client.company} · </span>}
                  <a href={`mailto:${client.email}`} className={styles.textLink}>
                    {client.email}
                  </a>
                </p>
                <p className={`mono ${local.since}`}>Added {formatDate(client.createdAt)}</p>
              </div>

              <p className={local.works}>
                <span className={local.worksCount}>{client.works}</span>
                <span>{client.works === 1 ? "work" : "works"}</span>
              </p>

              <div className={`${styles.btnRow} ${local.actions}`}>
                <button type="button" className={`${styles.btn} ${styles.btnSmall}`} onClick={() => setResetting(client)} aria-label={`New code for ${client.name}`}>
                  New code
                </button>
                <button type="button" className={`${styles.btn} ${styles.btnSmall} ${styles.btnDanger}`} onClick={() => setRemoving(client)} aria-label={`Delete ${client.name}`}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* ---- Add a client (the new access code is shown here, once) ---- */}
      <DashDialog
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a client"
        description="Name, email and company. An access code is created when you save, and you see it once."
      >
        {adding && <AddClientForm onClose={() => setAdding(false)} />}
      </DashDialog>

      {/* ---- New access code ---- */}
      <DashDialog
        open={resetting !== null}
        onClose={() => setResetting(null)}
        title="New access code"
        description={
          resetting ? `For ${resetting.name}. The current code stops working at once; anyone already signed in stays signed in until their session ends.` : undefined
        }
      >
        {resetting && <ResetCodeForm key={resetting.id} client={resetting} onClose={() => setResetting(null)} />}
      </DashDialog>

      {/* ---- Delete ---- */}
      <DashDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Delete this client?"
        description={
          removing
            ? `${removing.name} can no longer sign in${
                removing.works > 0 ? `, and their ${plural(removing.works, "work")} ${removing.works === 1 ? "is" : "are"} deleted with them` : ""
              }. The photo files themselves are not touched.`
            : undefined
        }
      >
        {removing && (
          <form
            className={styles.form}
            action={async (formData) => {
              await deleteClientAction(formData);
              setRemoving(null);
            }}
          >
            <input type="hidden" name="id" value={removing.id} />
            <div className={styles.formActions}>
              <button type="button" className={styles.btn} onClick={() => setRemoving(null)}>
                Keep them
              </button>
              <button type="submit" className={`${styles.btn} ${styles.btnDark}`}>
                Delete client
              </button>
            </div>
          </form>
        )}
      </DashDialog>
    </div>
  );
}

/* ------------------------------------------------------------ Add a client */

function AddClientForm({ onClose }: { onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(createClientAction, null);

  // The code is only ever in this component's state: closing the dialog unmounts it, and it is gone.
  if (result?.ok && result.code) {
    return <AccessCode heading="Client created." name={result.clientName ?? "the client"} email={result.clientEmail} code={result.code} onDone={onClose} />;
  }

  return (
    // Sent through a transition rather than `action={…}`: React empties a form after its action runs, which
    // would wipe the fields whenever the server turns the client down.
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <div className={styles.field}>
        <label htmlFor="client-name" className="mono eyebrow">
          Name
        </label>
        <input id="client-name" name="name" className={styles.control} maxLength={120} required autoComplete="off" autoFocus placeholder="Leïla Ben Salah" />
      </div>

      <div className={styles.field}>
        <label htmlFor="client-email" className="mono eyebrow">
          Email
        </label>
        <input
          id="client-email"
          name="email"
          type="email"
          className={styles.control}
          maxLength={200}
          required
          autoComplete="off"
          inputMode="email"
          placeholder="leila@example.com"
          aria-describedby="client-email-hint"
        />
        <p id="client-email-hint" className={local.hint}>
          They sign in with this address, so it must be one they can read.
        </p>
      </div>

      <div className={styles.field}>
        <label htmlFor="client-company" className="mono eyebrow">
          Company <span style={{ textTransform: "none", opacity: 0.7 }}>(optional)</span>
        </label>
        <input id="client-company" name="company" className={styles.control} maxLength={120} autoComplete="off" placeholder="Maison Firdaws" />
      </div>

      {result && !result.ok && (
        <p role="alert" className={styles.alert}>
          {result.error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={pending}>
          {pending ? "Creating…" : "Create client"}
        </button>
      </div>
    </form>
  );
}

/* ----------------------------------------------------------- New access code */

function ResetCodeForm({ client, onClose }: { client: ClientRow; onClose: () => void }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(resetClientCodeAction, null);

  if (result?.ok && result.code) {
    return <AccessCode heading="New access code created." name={result.clientName ?? client.name} email={result.clientEmail ?? client.email} code={result.code} onDone={onClose} />;
  }

  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="id" value={client.id} />

      {result && !result.ok && (
        <p role="alert" className={styles.alert}>
          {result.error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={onClose}>
          Keep the current code
        </button>
        <button type="submit" className={`${styles.btn} ${styles.btnDark}`} disabled={pending}>
          {pending ? "Creating…" : "Create new code"}
        </button>
      </div>
    </form>
  );
}

/* --------------------------------------------------------------- The code */

/** A new access code, shown once. Only a hash is stored, so this is the one chance to copy it. */
function AccessCode({ heading, name, email, code, onDone }: { heading: string; name: string; email?: string; code: string; onDone: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  // The form that was focused is gone: bring focus to the code so a screen reader reads it.
  useEffect(() => {
    panel.current?.focus();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // No clipboard access: the code is selectable, so it can still be copied by hand.
      setCopied(false);
    }
  };

  const firstName = name.split(" ")[0];
  const message = `Hello ${firstName},\n\nYour private area is ready. Sign in at ${window.location.origin}/login with this email address and the access code below.\n\nAccess code: ${code}\n\n${SITE.name}`;
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent(`Your access to ${SITE.name}`)}&body=${encodeURIComponent(message)}` : null;

  return (
    <div ref={panel} className={local.result} role="group" aria-label={heading} tabIndex={-1}>
      <p className={local.done}>{heading}</p>

      <div className={local.codeBox}>
        <p className="mono eyebrow">Access code for {name}</p>
        <code className={local.code}>{code}</code>
      </div>

      <p className={local.notice}>
        <strong>This is the only time it is shown.</strong> For security the code is stored scrambled, so it cannot be read back. Copy it now and give it to {firstName}; if it is lost, create a new one.
      </p>

      <p className="sr-only" aria-live="polite">
        {copied ? "Code copied" : ""}
      </p>

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={copy}>
          {copied ? "Copied" : "Copy code"}
        </button>
        {mailto && (
          <a href={mailto} className={styles.btn}>
            Email the code
          </a>
        )}
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createClientAction, deleteClientAction, resetClientCodeAction, type FormResult } from "@/app/(site)/admin/actions";
import { SITE } from "@/lib/content";
import { formatDate, initials, suggestUsername, type Client } from "@/lib/dashboard";
import { fold, matchesTerms, searchTerms } from "@/lib/search";
import DashDialog from "./DashDialog";
import DashSearch from "./DashSearch";
import Pager from "./Pager";
import styles from "./Dash.module.css";
import local from "./ClientsManager.module.css";

type ClientRow = Client & { works: number };

/** Clients shown on one page of the list. */
const PAGE_SIZE = 8;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The small facts shown under a client's name, in this order: how they sign in, how to reach them, their company. Whatever is empty is left out. */
function details(client: Client) {
  const parts = [];
  if (client.username) {
    parts.push(
      <span key="username" className={local.username}>
        @{client.username}
      </span>,
    );
  }
  if (client.phone) {
    parts.push(
      <a key="phone" href={`tel:${client.phone.replace(/[^\d+]/g, "")}`} className={styles.textLink}>
        {client.phone}
      </a>,
    );
  }
  // Only the clients added before usernames existed have an email.
  if (client.email) {
    parts.push(
      <a key="email" href={`mailto:${client.email}`} className={styles.textLink}>
        {client.email}
      </a>,
    );
  }
  if (client.company) parts.push(<span key="company">{client.company}</span>);
  return parts;
}

/**
 * Everything a search can find in a client: their name and username, how to reach them, where they live, the
 * collaboration (and the word "collaborator", so that finds them all), and the company of the older ones.
 * The phone is there twice, as typed and as bare digits, so "20123456" finds "+216 20 123 456".
 */
const searchText = (client: ClientRow) =>
  fold(
    [
      client.name,
      // With the "@" the list writes before it, so "@sami" finds "@sami.t".
      client.username && `@${client.username}`,
      client.phone,
      client.phone.replace(/\D/g, ""),
      client.email,
      client.address,
      client.company,
      client.collab && `collaborator ${client.collab}`,
    ].join(" "),
  );

export default function ClientsManager({ clients }: { clients: ClientRow[] }) {
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<ClientRow | null>(null);
  const [removing, setRemoving] = useState<ClientRow | null>(null);
  const [query, setQuery] = useState("");
  // The page of the list, counted from 1. It starts over when the search changes.
  const [pageNumber, setPageNumber] = useState(1);

  const workTotal = clients.reduce((total, client) => total + client.works, 0);
  // Newest first, so a client just added is on the first page and not hidden at the end of a long list.
  const sorted = useMemo(() => [...clients].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [clients]);
  // The search: every word typed has to be found (in any order). Its text is built once per client, not per keystroke.
  const texts = useMemo(() => new Map(clients.map((client) => [client.id, searchText(client)])), [clients]);
  const terms = searchTerms(query);
  const found = terms.length === 0 ? sorted : sorted.filter((client) => matchesTerms(texts.get(client.id) ?? "", terms));
  // Deleting clients can leave fewer pages than the one being shown: stay on the last one.
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pageNumber, pageCount);
  const first = (page - 1) * PAGE_SIZE;
  const onPage = found.slice(first, first + PAGE_SIZE);

  // A client is added at the top of the list: show it, whatever was searched for.
  const startAdding = () => {
    setQuery("");
    setPageNumber(1);
    setAdding(true);
  };

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Clients</h1>
          <p className={styles.sub}>
            The people you work for. Each client signs in with a username and a private access code, and sees only their own works.
            {clients.length > 0 && ` ${plural(clients.length, "client")} · ${plural(workTotal, "work")}.`}
          </p>
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={startAdding}>
          Add client
        </button>
      </header>

      {clients.length === 0 ? (
        <div className={`${styles.card} ${styles.empty}`}>
          <p className={styles.emptyTitle}>No clients yet</p>
          <p className={styles.emptyText}>Add a client to give them a private access code. Their works then appear in their own area once you create them.</p>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <DashSearch
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPageNumber(1);
              }}
              label="Search clients"
              placeholder="Search name, username, phone…"
              resultCount={found.length}
            />
          </div>

          {found.length === 0 ? (
            <div className={`${styles.card} ${styles.empty}`}>
              <p className={styles.emptyTitle}>Nothing here</p>
              <p className={styles.emptyText}>No client matches “{query.trim()}”. Try a name, username, phone number, address or collaboration.</p>
            </div>
          ) : (
            <ul className={`${styles.card} ${local.list}`}>
              {onPage.map((client) => (
                <li key={client.id} className={local.row}>
                  <span className={styles.avatar} aria-hidden="true">
                    {initials(client.name)}
                  </span>

                  <div className={local.text}>
                    <h2 className={local.name}>{client.name}</h2>
                    {client.collab && <p className={`mono ${local.collab}`}>Collaborator · {client.collab}</p>}
                    <p className={local.meta}>
                      {details(client).map((part, index) => (
                        <span key={part.key}>
                          {index > 0 && " · "}
                          {part}
                        </span>
                      ))}
                    </p>
                    {client.address && <p className={local.meta}>{client.address}</p>}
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

          <Pager page={page} pageCount={pageCount} from={first} count={onPage.length} total={found.length} label="Pages of clients" onPage={setPageNumber} />
        </>
      )}

      {/* ---- Add a client (the new access code is shown here, once) ---- */}
      <DashDialog
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a client"
        description="Their name, address and phone, the username they sign in with, and the collaboration if they are a collaborator. An access code goes with the username: it is created when you save, and you see it once."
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

  // What is typed in the name and the username. The username follows the name until the studio types one of its own.
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [ownUsername, setOwnUsername] = useState(false);
  const [isCollab, setIsCollab] = useState(false);

  // The code is only ever in this component's state: closing the dialog unmounts it, and it is gone.
  if (result?.ok && result.code) {
    return <AccessCode heading="Client created." name={result.clientName ?? "the client"} username={result.clientUsername} email={result.clientEmail} code={result.code} onDone={onClose} />;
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
        <input
          id="client-name"
          name="name"
          className={styles.control}
          maxLength={120}
          required
          autoComplete="off"
          autoFocus
          placeholder="Leïla Ben Salah"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (!ownUsername) setUsername(suggestUsername(event.target.value));
          }}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="client-username" className="mono eyebrow">
          Username
        </label>
        <input
          id="client-username"
          name="username"
          className={styles.control}
          maxLength={32}
          minLength={3}
          pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,31}"
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="leila.bensalah"
          aria-describedby="client-username-hint"
          value={username}
          onChange={(event) => {
            const value = event.target.value.toLowerCase();
            setUsername(value);
            // Emptied again: go back to following the name.
            setOwnUsername(value !== "");
          }}
        />
        <p id="client-username-hint" className={local.hint}>
          What they type to sign in, with the access code. Letters, numbers, dots, dashes or underscores; it must be unique.
        </p>
      </div>

      <div className={styles.field}>
        <label htmlFor="client-phone" className="mono eyebrow">
          Phone number
        </label>
        <input id="client-phone" name="phone" type="tel" className={styles.control} maxLength={30} required autoComplete="off" inputMode="tel" placeholder="+216 20 123 456" />
      </div>

      <div className={styles.field}>
        <label htmlFor="client-address" className="mono eyebrow">
          Address
        </label>
        <input id="client-address" name="address" className={styles.control} maxLength={200} required autoComplete="off" placeholder="12 Rue de Marseille, Tunis" />
      </div>

      <label className={local.toggle}>
        <input type="checkbox" name="isCollab" checked={isCollab} onChange={(event) => setIsCollab(event.target.checked)} />
        <span>This client is a collaborator</span>
      </label>

      {isCollab && (
        <div className={styles.field}>
          <label htmlFor="client-collab" className="mono eyebrow">
            Collaboration name
          </label>
          <input id="client-collab" name="collab" className={styles.control} maxLength={120} required autoComplete="off" autoFocus placeholder="The Turquoise Collection" />
        </div>
      )}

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
    return (
      <AccessCode
        heading="New access code created."
        name={result.clientName ?? client.name}
        username={result.clientUsername ?? client.username}
        email={result.clientEmail ?? client.email}
        code={result.code}
        onDone={onClose}
      />
    );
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
function AccessCode({
  heading,
  name,
  username,
  email,
  code,
  onDone,
}: {
  heading: string;
  name: string;
  /** What they sign in with. Missing for a client added before usernames existed: they use their email. */
  username?: string;
  email?: string;
  code: string;
  onDone: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<"code" | "message" | null>(null);

  // The form that was focused is gone: bring focus to the code so a screen reader reads it.
  useEffect(() => {
    panel.current?.focus();
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const firstName = name.split(" ")[0];
  const signIn = username ? `with the username ${username}` : "with this email address";
  const message = `Hello ${firstName},\n\nYour private area is ready. Sign in at ${window.location.origin}/login ${signIn} and the access code below.\n\nAccess code: ${code}\n\n${SITE.name}`;

  const copy = async (what: "code" | "message") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? code : message);
      setCopied(what);
    } catch {
      // No clipboard access: the code is selectable, so it can still be copied by hand.
      setCopied(null);
    }
  };
  const mailto = email ? `mailto:${email}?subject=${encodeURIComponent(`Your access to ${SITE.name}`)}&body=${encodeURIComponent(message)}` : null;

  return (
    <div ref={panel} className={local.result} role="group" aria-label={heading} tabIndex={-1}>
      <p className={local.done}>{heading}</p>

      <div className={local.codeBox}>
        {username && (
          <>
            <p className="mono eyebrow">Username</p>
            <code className={local.login}>{username}</code>
          </>
        )}
        <p className="mono eyebrow">Access code for {name}</p>
        <code className={local.code}>{code}</code>
      </div>

      <p className={local.notice}>
        <strong>This is the only time it is shown.</strong> For security the code is stored scrambled, so it cannot be read back. Copy it now and give it to {firstName}; if it is lost, create a new one.
      </p>

      <p className="sr-only" aria-live="polite">
        {copied === "code" ? "Code copied" : copied === "message" ? "Message copied" : ""}
      </p>

      <div className={styles.formActions}>
        <button type="button" className={styles.btn} onClick={() => copy("code")}>
          {copied === "code" ? "Copied" : "Copy code"}
        </button>
        {/* The sign-in details in a sentence, ready to paste into a message (the phone number is in the list). */}
        <button type="button" className={styles.btn} onClick={() => copy("message")}>
          {copied === "message" ? "Copied" : "Copy message"}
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

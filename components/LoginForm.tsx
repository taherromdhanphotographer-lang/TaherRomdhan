"use client";

import { useActionState, useId, useState } from "react";
import { signInAction, type LoginState } from "@/app/(site)/login/actions";
import styles from "./Login.module.css";

type Role = LoginState["role"];

type LoginFormProps = {
  initialRole: Role;
  /** Shown in development only: a demo client to sign in as with one click. */
  demo?: { email: string; code: string };
};

const USER_ICON = "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z";
const MAIL_ICON = "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm18 2-10 7L2 6";
const LOCK_ICON = "M7 11V7a5 5 0 0 1 10 0v4M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z";
const KEY_ICON = "m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4";
const ARROW_ICON = "M5 12h14m-6-6 6 6-6 6";

function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

const COPY: Record<
  Role,
  {
    /** The first field: a client's username, the studio's email. */
    login: string;
    loginPlaceholder: string;
    loginType: string;
    loginAutoComplete: string;
    loginIcon: string;
    secret: string;
    placeholder: string;
    autoComplete: string;
    type: string;
    icon: string;
  }
> = {
  client: {
    login: "Username",
    // A client added before usernames existed signs in with their email: it is accepted in the same field.
    loginPlaceholder: "your username or email",
    loginType: "text",
    loginAutoComplete: "username",
    loginIcon: USER_ICON,
    secret: "Access code",
    placeholder: "XXXXX-XXXXX",
    autoComplete: "one-time-code",
    type: "text",
    icon: KEY_ICON,
  },
  admin: {
    login: "Email",
    loginPlaceholder: "you@example.com",
    loginType: "email",
    loginAutoComplete: "email",
    loginIcon: MAIL_ICON,
    secret: "Password",
    placeholder: "Your studio password",
    autoComplete: "current-password",
    type: "password",
    icon: LOCK_ICON,
  },
};

export default function LoginForm({ initialRole, demo }: LoginFormProps) {
  const uid = useId();
  const [role, setRole] = useState<Role>(initialRole);
  // Filling in the demo client remounts the inputs with these as their starting values.
  const [prefill, setPrefill] = useState<{ login: string; secret: string } | null>(null);
  const [state, action, pending] = useActionState<LoginState, FormData>(signInAction, {
    role: initialRole,
    login: "",
    error: null,
  });

  const copy = COPY[role];
  // After a failed attempt the field keeps the username (or email) that was typed, not the password or code.
  const login = prefill?.login ?? state.login;
  const error = state.role === role ? state.error : null;

  return (
    <form action={action} className={styles.form} noValidate>
      <span className={styles.badge} aria-hidden="true">
        <Icon path={LOCK_ICON} size={24} />
      </span>

      <div className={styles.head}>
        <h1 id="login-title" className={styles.title}>
          {role === "client" ? "Welcome back" : "Studio sign in"}
        </h1>
        <p className={styles.hint}>
          {role === "client" ? "Sign in with the username and access code Taher sent you." : "For the photographer only."}
        </p>
      </div>

      <div className={styles.switch} role="radiogroup" aria-label="I am signing in as">
        {(["client", "admin"] as const).map((value) => (
          <label key={value} className={styles.switchOption}>
            <input
              type="radio"
              name="role"
              value={value}
              checked={role === value}
              onChange={() => {
                setRole(value);
                setPrefill(null);
              }}
            />
            <span className="mono">{value === "client" ? "Client" : "Studio"}</span>
          </label>
        ))}
        <span className={styles.switchThumb} data-role={role} aria-hidden="true" />
      </div>

      <div className={styles.field}>
        <label htmlFor={`${uid}-login`} className="mono eyebrow">
          {copy.login}
        </label>
        <div className={styles.inputWrap}>
          <span className={styles.inputIcon} aria-hidden="true">
            <Icon path={copy.loginIcon} size={18} />
          </span>
          <input
            key={`login-${prefill ? "demo" : "typed"}-${role}`}
            id={`${uid}-login`}
            name="login"
            className={styles.control}
            type={copy.loginType}
            autoComplete={copy.loginAutoComplete}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            defaultValue={login}
            placeholder={copy.loginPlaceholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-error` : undefined}
          />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor={`${uid}-secret`} className="mono eyebrow">
          {copy.secret}
        </label>
        <div className={styles.inputWrap}>
          <span className={styles.inputIcon} aria-hidden="true">
            <Icon path={copy.icon} size={18} />
          </span>
          <input
            key={`secret-${prefill ? "demo" : "typed"}-${role}`}
            id={`${uid}-secret`}
            name="secret"
            className={styles.control}
            type={copy.type}
            autoComplete={copy.autoComplete}
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={200}
            defaultValue={prefill?.secret ?? ""}
            placeholder={copy.placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-error` : undefined}
          />
        </div>
      </div>

      {error && (
        <p id={`${uid}-error`} role="alert" className={styles.alert}>
          {error}
        </p>
      )}

      <button type="submit" className={styles.submit} disabled={pending}>
        <span>{pending ? "Signing in…" : "Sign in"}</span>
        <span className={styles.submitIcon} aria-hidden="true">
          <Icon path={ARROW_ICON} size={20} />
        </span>
      </button>

      {role === "client" && <p className={styles.note}>Private to you. Nobody else can open your work.</p>}

      {demo && role === "client" && (
        <div className={styles.demo}>
          <p className="mono">Development only</p>
          <button
            type="button"
            className={styles.demoButton}
            onClick={() => setPrefill({ login: demo.email, secret: demo.code })}
          >
            Fill in the demo client
          </button>
        </div>
      )}
    </form>
  );
}

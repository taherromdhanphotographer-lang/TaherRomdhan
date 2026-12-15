import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { toClient, type Client } from "./dashboard";
import { readDb } from "./db";
import { safeEqual } from "./secrets";

/**
 * Sign-in for the two dashboards.
 *
 * A session is a signed cookie (`<payload>.<hmac>`): the studio ("admin") or one client. It holds no
 * secret, only who you are and when it ends, and cannot be changed without `SESSION_SECRET`.
 *
 * Environment variables (see .env.example):
 *   SESSION_SECRET   required in production; any long random string
 *   ADMIN_PASSWORD   the studio password (required in production)
 *   ADMIN_EMAIL      optional: when set, the studio sign-in also checks the email
 */

export const SESSION_COOKIE = "session";
export const SESSION_DAYS = 7;

export type Session = { role: "admin" } | { role: "client"; clientId: string };

type Payload = Session & { exp: number };

const isProduction = process.env.NODE_ENV === "production";

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (isProduction) throw new Error("SESSION_SECRET is not set.");
  return "development-only-secret-do-not-use-in-production";
}

/** The studio password. In development there is a default so the dashboard can be tried at once. */
export function adminCredentials(): { email?: string; password: string } | null {
  const password = process.env.ADMIN_PASSWORD ?? (isProduction ? undefined : "studio-demo");
  if (!password) return null;
  return { email: process.env.ADMIN_EMAIL || undefined, password };
}

const sign = (body: string) => createHmac("sha256", sessionSecret()).update(body).digest("base64url");

export function createSessionToken(session: Session): string {
  const payload: Payload = { ...session, exp: Date.now() + SESSION_DAYS * 86_400_000 };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function readSessionToken(token: string | undefined): Session | null {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature || !safeEqual(signature, sign(body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Payload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    if (payload.role === "admin") return { role: "admin" };
    if (payload.role === "client" && typeof payload.clientId === "string") {
      return { role: "client", clientId: payload.clientId };
    }
  } catch {
    // A cookie that does not parse is the same as no cookie.
  }
  return null;
}

export async function setSessionCookie(session: Session) {
  (await cookies()).set(SESSION_COOKIE, createSessionToken(session), {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Who is signed in, or null. Read once per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  return readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
});

/** For every studio page and action: anyone else is sent to the studio sign-in. */
export async function requireAdmin(): Promise<void> {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/login?role=admin");
}

/** For every client page: the signed-in client, or the client sign-in. A deleted client is signed out. */
export async function requireClient(): Promise<Client> {
  const session = await getSession();
  if (session?.role !== "client") redirect("/login");
  const record = (await readDb()).clients.find((client) => client.id === session.clientId);
  if (!record) redirect("/login");
  return toClient(record);
}

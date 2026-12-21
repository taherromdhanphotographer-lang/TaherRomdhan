"use server";

import { redirect } from "next/navigation";
import { adminCredentials, clearSessionCookie, setSessionCookie } from "@/lib/auth";
import { normalizeCode, safeEqual, verifySecret } from "@/lib/secrets";
import { findClientByLogin } from "@/lib/store/clients";

export type LoginState = {
  role: "client" | "admin";
  /** What was typed in the first field (a client's username, the studio's email), so a failed attempt does not empty it. */
  login: string;
  error: string | null;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The same answer for "no such account" and "wrong secret", so the form never reveals which usernames or emails exist. */
const REFUSED = {
  client: "That username and access code do not match. Please try again.",
  admin: "That email and password do not match. Please try again.",
};

export async function signInAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const role = formData.get("role") === "admin" ? "admin" : "client";
  const login = String(formData.get("login") ?? "").trim().toLowerCase().slice(0, 200);
  const secret = String(formData.get("secret") ?? "").slice(0, 200);
  const fail = async (error: string): Promise<LoginState> => {
    await wait(400); // slows down guessing
    return { role, login, error };
  };

  if (!login || !secret) return fail(role === "admin" ? "Enter your email and your password." : "Enter your username and your access code.");

  if (role === "admin") {
    const admin = adminCredentials();
    if (!admin) return fail("Studio sign-in is not set up on this server.");
    const emailOk = !admin.email || safeEqual(login, admin.email.toLowerCase());
    const passwordOk = safeEqual(secret, admin.password);
    if (!(emailOk && passwordOk)) return fail(REFUSED.admin);
    await setSessionCookie({ role: "admin" });
    redirect("/admin");
  }

  // A client signs in with their username. (A client added before usernames existed has none, and uses their email.)
  const client = await findClientByLogin(login);
  // Always do the slow hash comparison, so the response time does not reveal whether the username exists.
  const known = client?.codeHash ?? "scrypt$00$00";
  const matches = verifySecret(normalizeCode(secret), known) && !!client;
  if (!client || !matches) return fail(REFUSED.client);
  await setSessionCookie({ role: "client", clientId: client.id });
  redirect("/client");
}

export async function signOutAction() {
  await clearSessionCookie();
  redirect("/login");
}

"use server";

import { redirect } from "next/navigation";
import { adminCredentials, clearSessionCookie, setSessionCookie } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { normalizeCode, safeEqual, verifySecret } from "@/lib/secrets";

export type LoginState = {
  role: "client" | "admin";
  /** The email that was typed, so a failed attempt does not empty the field. */
  email: string;
  error: string | null;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The same answer for "no such account" and "wrong secret", so the form never reveals which emails exist. */
const REFUSED = "That email and code (or password) do not match. Please try again.";

export async function signInAction(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const role = formData.get("role") === "admin" ? "admin" : "client";
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const secret = String(formData.get("secret") ?? "").slice(0, 200);
  const fail = async (error: string): Promise<LoginState> => {
    await wait(400); // slows down guessing
    return { role, email, error };
  };

  if (!email || !secret) return fail("Enter your email and your " + (role === "admin" ? "password." : "access code."));

  if (role === "admin") {
    const admin = adminCredentials();
    if (!admin) return fail("Studio sign-in is not set up on this server.");
    const emailOk = !admin.email || safeEqual(email, admin.email.toLowerCase());
    const passwordOk = safeEqual(secret, admin.password);
    if (!(emailOk && passwordOk)) return fail(REFUSED);
    await setSessionCookie({ role: "admin" });
    redirect("/admin");
  }

  const client = (await readDb()).clients.find((candidate) => candidate.email.toLowerCase() === email);
  // Always do the slow hash comparison, so the response time does not reveal whether the email exists.
  const known = client?.codeHash ?? "scrypt$00$00";
  const matches = verifySecret(normalizeCode(secret), known) && !!client;
  if (!client || !matches) return fail(REFUSED);
  await setSessionCookie({ role: "client", clientId: client.id });
  redirect("/client");
}

export async function signOutAction() {
  await clearSessionCookie();
  redirect("/login");
}

import { redirect } from "next/navigation";

/**
 * The studio has no page of its own at /admin: it opens on its first tab. (Signing in lands here, and
 * so does the logo; each page under /admin checks the session itself, so a visitor who is not signed
 * in is sent on to the sign-in page from there.)
 */
export default function AdminHomePage() {
  redirect("/admin/requests");
}

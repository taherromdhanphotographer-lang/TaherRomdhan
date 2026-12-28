import type { Metadata } from "next";
import DashShell from "@/components/DashShell";
import type { NavItem } from "@/components/DashNav";
import { SITE } from "@/lib/content";

export const metadata: Metadata = {
  title: { default: `Studio — ${SITE.name}`, template: `%s — Studio` },
  // Private area: keep it out of search results.
  robots: { index: false, follow: false },
};

const NAV: NavItem[] = [
  { label: "Requests", href: "/admin/requests", icon: "requests", prefix: true },
  { label: "Schedule", href: "/admin/schedule", icon: "schedule", prefix: true },
  { label: "Clients", href: "/admin/clients", icon: "clients", prefix: true },
  { label: "Works", href: "/admin/works", icon: "works", prefix: true },
  { label: "Gallery", href: "/admin/gallery", icon: "gallery", prefix: true },
  { label: "Packs", href: "/admin/packs", icon: "packs", prefix: true },
  { label: "Bon plan", href: "/admin/collaborations", icon: "collaborations", prefix: true },
];

/** The frame is static; each page checks the session itself (see lib/dal.ts) before it shows anything. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <DashShell variant="admin" nav={NAV}>
      {children}
    </DashShell>
  );
}

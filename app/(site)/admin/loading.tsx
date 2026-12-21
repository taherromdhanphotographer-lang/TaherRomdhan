import DashSkeleton from "@/components/DashSkeleton";

/**
 * Shown while a studio page checks the session and loads its data. Every page under /admin reads the
 * session (see lib/dal.ts), so this is also the <Suspense> boundary that lets the static frame
 * (the sidebar in layout.tsx) be prerendered while the page itself streams in.
 */
export default function Loading() {
  return <DashSkeleton />;
}

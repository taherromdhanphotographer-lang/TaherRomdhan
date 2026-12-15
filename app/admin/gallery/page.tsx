import type { Metadata } from "next";
import GalleryManager from "@/components/GalleryManager";
import { listAdminGallery } from "@/lib/dal";

export const metadata: Metadata = { title: "Gallery" };

export default async function GalleryAdminPage() {
  return <GalleryManager categories={await listAdminGallery()} />;
}

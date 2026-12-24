import type { Metadata } from "next";
import HeroManager from "@/components/HeroManager";
import { getHeroAdminData } from "@/lib/dal";

export const metadata: Metadata = { title: "Home hero" };

export default async function HeroAdminPage() {
  return <HeroManager {...await getHeroAdminData()} />;
}

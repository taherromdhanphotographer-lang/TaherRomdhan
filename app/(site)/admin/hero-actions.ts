"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { PHOTO_LIBRARY } from "@/lib/content";
import { HERO_TAG } from "@/lib/hero";
import { MAX_HERO_IMAGES } from "@/lib/hero-model";
import { sourceIds } from "@/lib/store/files";
import { saveHeroImages } from "@/lib/store/hero";
import { purgeStorage } from "@/lib/uploads";
import type { FormResult } from "./actions";

const PHOTO_SRC = new Set(PHOTO_LIBRARY.map((photo) => photo.src));

/** Sets the photographs of the home page's hero, in order. None at all brings back the site's own set. */
export async function saveHeroAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const sources = [...new Set(formData.getAll("photos").map(String))];
  if (sources.length > MAX_HERO_IMAGES) return { ok: false, error: `The hero can show ${MAX_HERO_IMAGES} photographs at most.` };

  const fileIds = await sourceIds(sources, "image", PHOTO_SRC);
  if (!fileIds || !(await saveHeroImages(fileIds))) return { ok: false, error: "One of the selected photographs is not available." };

  await purgeStorage();
  revalidateTag(HERO_TAG, { expire: 0 });
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Saved. The home page shows the change now." };
}

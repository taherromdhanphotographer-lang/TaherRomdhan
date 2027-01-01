"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { PACKS_TAG } from "@/lib/packs";
import { PACK_LIMITS } from "@/lib/packs-model";
import { deletePack, movePack, savePack } from "@/lib/store/packs";
import type { FormResult } from "./actions";

/** Everything the studio can change in the packs. Each action checks the session and validates its input. */

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
/** One feature per line. */
const lines = (formData: FormData, name: string) =>
  field(formData, name)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

function packsChanged() {
  // `expire: 0`: the cached packs are dropped now, not served stale while they refresh.
  revalidateTag(PACKS_TAG, { expire: 0 });
  revalidatePath("/admin", "layout");
}

/** Adds a pack (no `id`) or changes one (with its `id`). */
export async function savePackAction(_previous: FormResult, formData: FormData): Promise<FormResult> {
  await requireAdmin();
  const id = field(formData, "id");
  const text = (name: string, max: number) => field(formData, name).slice(0, max);
  const list = (name: string) => lines(formData, name).map((line) => line.slice(0, PACK_LIMITS.feature));

  const pack = {
    name: text("name", PACK_LIMITS.name),
    description: text("description", PACK_LIMITS.description),
    features: list("features"),
    price: text("price", PACK_LIMITS.price),
    featured: formData.get("featured") === "on",
    fr: {
      name: text("nameFr", PACK_LIMITS.name),
      description: text("descriptionFr", PACK_LIMITS.description),
      features: list("featuresFr"),
      price: text("priceFr", PACK_LIMITS.price),
    },
    ar: {
      name: text("nameAr", PACK_LIMITS.name),
      description: text("descriptionAr", PACK_LIMITS.description),
      features: list("featuresAr"),
      price: text("priceAr", PACK_LIMITS.price),
    },
  };

  if (!pack.name) return { ok: false, error: "Give the pack a name." };
  if (pack.features.length === 0) return { ok: false, error: "Add at least one thing the pack includes." };
  if (pack.features.length > PACK_LIMITS.features || pack.fr.features.length > PACK_LIMITS.features || pack.ar.features.length > PACK_LIMITS.features) {
    return { ok: false, error: `A pack can list ${PACK_LIMITS.features} things at most.` };
  }

  const outcome = await savePack(id, pack, PACK_LIMITS.packs);
  if (outcome === "missing") return { ok: false, error: "That pack no longer exists." };
  if (outcome === "full") return { ok: false, error: `There is room for ${PACK_LIMITS.packs} packs. Delete one first.` };

  packsChanged();
  return { ok: true, message: "Saved." };
}

export async function deletePackAction(formData: FormData) {
  await requireAdmin();
  await deletePack(field(formData, "id"));
  packsChanged();
}

export async function movePackAction(formData: FormData) {
  await requireAdmin();
  await movePack(field(formData, "id"), field(formData, "direction") === "up" ? -1 : 1);
  packsChanged();
}

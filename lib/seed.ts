import "server-only";
import { COLLABORATIONS, COLLAB_CATEGORIES, GALLERY_CATEGORIES, GALLERY_ITEMS, PHOTO_LIBRARY, VIDEO_LIBRARY } from "./content";
import { defaultGallery } from "./gallery-model";
import { hashSecret, normalizeCode } from "./secrets";
import { sourceIds } from "./store/files";
import { addReservation } from "./store/reservations";
import { saveWork } from "./store/works";
import { db, must } from "./supabase";

/**
 * The starting data of a new database. Run it with `npm run db:seed` (scripts/seed.mjs); it changes nothing that is already there.
 *
 *   The site     the collaborations (and their categories) and the gallery of lib/content.ts, so a new site is not empty.
 *                Needed once, in every database the public site reads.
 *   The demo     three clients with works, a few reservations and collaboration requests, so both dashboards have something to
 *                show. DEMO DATA FOR DEVELOPMENT ONLY: the clients' access codes below are in this repository, so anyone can
 *                sign in as them. Never load it into the database of a live site (`npm run db:seed -- --site-only`).
 */

export const DEMO_CLIENTS = [
  { username: "claire.beaumont", name: "Claire Beaumont", email: "claire.beaumont@example.com", address: "14 Rue de la Paix, Paris", phone: "+33 1 42 00 00 01", collab: "Avenor Autumn", company: "Avenor", code: "CLAIRE-DEMO" },
  { username: "ines.bensalah", name: "Ines Ben Salah", email: "ines.bensalah@example.com", address: "8 Avenue Habib Bourguiba, Tunis", phone: "+216 20 000 002", collab: "", company: "", code: "INES-DEMO" },
  { username: "julian.vance", name: "Julian Vance", email: "julian.vance@example.com", address: "22 Kings Road, London", phone: "+44 20 7946 0003", collab: "", company: "Stonehaven", code: "JULIAN-DEMO" },
] as const;

const PHOTO_SRC: ReadonlySet<string> = new Set(PHOTO_LIBRARY.map((photo) => photo.src));
/** The example film (public/videos/sample-film.mp4) and the screen recordings the library offers. */
const SAMPLE_FILM = "/videos/sample-film.mp4";
const FILM_SRC: ReadonlySet<string> = new Set([SAMPLE_FILM, ...VIDEO_LIBRARY.map((video) => video.src)]);

const count = async (table: string): Promise<number> => (await db().from(table).select("*", { count: "exact", head: true })).count ?? 0;

const photoIds = async (srcs: readonly string[]) => {
  const ids = await sourceIds(srcs, "image", PHOTO_SRC);
  if (!ids) throw new Error(`A photograph is not in the library (lib/content.ts): ${srcs.join(", ")}`);
  return ids;
};

/* ------------------------------------------------------------------ The site */

/** The collaborations and the gallery. Each part is skipped when the database already has some. */
export async function seedSite(): Promise<string[]> {
  const log: string[] = [];

  if ((await count("collab_categories")) > 0 || (await count("collaborations")) > 0) {
    log.push("Collaborations: skipped, the database already has some.");
  } else {
    const categories = new Map<string, string>();
    const slugs: string[] = [];
    try {
      // One by one: a category's place is the moment it is added.
      for (const name of COLLAB_CATEGORIES.filter((category) => category !== "All")) {
        const added = must("add a category", await db().from("collab_categories").insert({ name }).select("id"));
        categories.set(name, (added as { id: string }[])[0].id);
      }
      // The newest goes first, so the list is added from its end.
      for (const entry of [...COLLABORATIONS].reverse()) {
        const category = categories.get(entry.category);
        if (!category) throw new Error(`The category "${entry.category}" of "${entry.title}" is not in COLLAB_CATEGORIES.`);
        const images = await photoIds(entry.images.map((image) => image.src));
        const films = entry.videos ? await sourceIds(entry.videos.map((film) => film.src), "video", new Set(entry.videos.map((film) => film.src))) : [];
        if (!films) throw new Error(`A film of "${entry.title}" could not be found.`);
        const saved = must(
          "add a collaboration",
          await db().rpc("save_collaboration", {
            p_id: null,
            p_data: {
              slug: entry.slug,
              title: entry.title,
              partner: entry.partner,
              category_id: category,
              year: entry.year,
              summary: entry.summary,
              location: entry.location,
              role: entry.role,
              story: entry.story,
              deliverables: entry.deliverables,
              credits: entry.credits,
              quote: entry.quote ?? null,
              images: entry.images.map((image, index) => ({ file_id: images[index], alt: image.alt })),
              videos: (entry.videos ?? []).map((film, index) => ({ file_id: films[index], title: film.title })),
            },
          }),
        ) as { ok: boolean; reason?: string };
        if (!saved.ok) throw new Error(`Could not add "${entry.title}": ${saved.reason}`);
        slugs.push(entry.slug);
      }
    } catch (error) {
      // All or nothing: a half-added set would make the next run skip the rest.
      if (slugs.length > 0) await db().from("collaborations").delete().in("slug", slugs);
      if (categories.size > 0) await db().from("collab_categories").delete().in("id", [...categories.values()]);
      throw error;
    }
    log.push(`Collaborations: ${COLLABORATIONS.length} added, in ${categories.size} categories.`);
  }

  if ((await count("gallery_categories")) > 0) {
    log.push("Gallery: skipped, the database already has one.");
  } else {
    let projects = 0;
    const categoryIds: string[] = [];
    try {
      for (const category of defaultGallery(GALLERY_ITEMS, GALLERY_CATEGORIES)) {
        const added = must("add a gallery category", await db().from("gallery_categories").insert({ name: category.name }).select("id")) as { id: string }[];
        categoryIds.push(added[0].id);
        for (const project of category.projects) {
          const created = must("add a project", await db().from("gallery_projects").insert({ category_id: added[0].id, title: project.title }).select("id")) as { id: string }[];
          const ids = await photoIds(project.images.map((image) => image.src));
          const replaced = must("add a project's photographs", await db().rpc("replace_gallery_images", { p_project: created[0].id, p_items: project.images.map((image, index) => ({ file_id: ids[index], alt: image.alt })) })) as { ok: boolean; reason?: string };
          if (!replaced.ok) throw new Error(`Could not add the photographs of "${project.title}": ${replaced.reason}`);
          projects += 1;
        }
      }
    } catch (error) {
      // All or nothing, as above (the projects and their photographs go with their category).
      if (categoryIds.length > 0) await db().from("gallery_categories").delete().in("id", categoryIds);
      throw error;
    }
    log.push(`Gallery: ${GALLERY_CATEGORIES.length} categories and ${projects} projects added.`);
  }

  return log;
}

/* ------------------------------------------------------------------ The demo */

const pick = (...indexes: number[]) => indexes.map((index) => PHOTO_LIBRARY[index].src);

const DEMO_WORKS = [
  {
    client: "claire.beaumont",
    title: "Avenor Autumn Campaign",
    category: "Brand campaign",
    shotOn: "2026-10-14",
    stage: "delivered",
    note: "Thank you for such a generous brief, Claire. The black-and-gold set was a joy to light. Every frame is yours to use across print and social.",
    photos: pick(8, 9, 15, 16, 17, 18),
    // The example film, so the client area has a video tile to show.
    films: [SAMPLE_FILM],
    daysAgo: 50,
    deliveredOn: "2026-11-06",
  },
  { client: "claire.beaumont", title: "Team Portraits", category: "Portraits", shotOn: "2026-11-20", stage: "editing", note: "", photos: [], films: [], daysAgo: 12, deliveredOn: null },
  {
    client: "ines.bensalah",
    title: "Wedding Day, Hammamet",
    category: "Weddings",
    shotOn: "2026-09-12",
    stage: "delivered",
    note: "What a day. I hope these bring it all back: the quiet moments between the big ones are my favourites.",
    photos: pick(0, 1, 2, 3, 4, 5, 6, 7),
    films: [],
    daysAgo: 80,
    deliveredOn: "2026-10-02",
  },
  {
    client: "ines.bensalah",
    title: "Engagement Session",
    category: "Portraits",
    shotOn: "2026-06-03",
    stage: "delivered",
    note: "A golden-hour walk through the garden, exactly as planned.",
    photos: pick(14, 10, 11, 13, 12),
    films: [],
    daysAgo: 170,
    deliveredOn: "2026-06-20",
  },
  { client: "julian.vance", title: "Stonehaven Pavilion", category: "Architecture", shotOn: "2026-11-28", stage: "shot", note: "", photos: [], films: [], daysAgo: 8, deliveredOn: null },
] as const;

const DEMO_RESERVATIONS = [
  { name: "Sofia Marchetti", address: "Via Garibaldi 14, Milan", phone: "+39 333 123 4567", sessionType: "portrait", date: "2027-01-17", timeSlot: "", notes: "A portrait session for my 30th birthday, ideally outdoors.", status: "new", hoursAgo: 3 },
  { name: "Karim Trabelsi", address: "Rue de la Liberté 8, Tunis", phone: "+216 98 765 432", sessionType: "editorial", date: "2027-02-04", timeSlot: "morning", notes: "Lookbook for a small menswear label. Eight looks, one location.", status: "new", hoursAgo: 20 },
  { name: "Amel Jaziri", address: "Avenue Habib Bourguiba 52, Gafsa", phone: "+216 22 345 678", sessionType: "architectural", date: "2026-12-19", timeSlot: "afternoon", notes: "Our new restaurant interior, before opening.", status: "confirmed", hoursAgo: 24 * 6 },
] as const;

const DEMO_COLLAB_REQUESTS = [
  { name: "Leïla Ferchichi", email: "leila@maisonlune.example", brand: "Maison Lune", link: "@maisonlune", type: "editorial", timeframe: "soon", message: "We are launching a bridal capsule in spring and loved the Turquoise Collection. Could we talk about a shoot in the same spirit?", reference: "turquoise-collection", status: "new", hoursAgo: 7 },
  { name: "Marc Dubois", email: "marc@palaisdesroses.example", brand: "Palais des Roses", link: "palaisdesroses.example", type: "venue", timeframe: "year", message: "A heritage guesthouse looking for a portrait series for our new website, a little like Nuit des Arcades.", reference: "nuit-des-arcades", status: "new", hoursAgo: 30 },
  { name: "Yasmine Khelifi", email: "yasmine@studiokhelifi.example", brand: "Studio Khelifi", link: "", type: "artist", timeframe: "flexible", message: "I am a ceramicist and would love to trade work for a still-life series. No deadline.", reference: "", status: "replied", hoursAgo: 24 * 9 },
] as const;

/** Demo clients, their works, reservations and collaboration requests. Each is skipped when it is already there. */
export async function seedDemo(): Promise<string[]> {
  const log: string[] = [];
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

  // Clients.
  const clientIds = new Map<string, string>();
  let added = 0;
  for (const [index, client] of DEMO_CLIENTS.entries()) {
    const existing = must("find a demo client", await db().from("clients").select("id").eq("username", client.username).limit(1)) as { id: string }[];
    if (existing[0]) {
      clientIds.set(client.username, existing[0].id);
      continue;
    }
    const created = must(
      "add a demo client",
      await db()
        .from("clients")
        .insert({
          name: client.name,
          username: client.username,
          email: client.email,
          address: client.address,
          phone: client.phone,
          collab: client.collab,
          company: client.company,
          code_hash: hashSecret(normalizeCode(client.code)),
          created_at: ago(24 * 90 - index * 24),
        })
        .select("id"),
    ) as { id: string }[];
    clientIds.set(client.username, created[0].id);
    added += 1;
  }
  log.push(`Clients: ${added} added, ${DEMO_CLIENTS.length - added} already there.`);

  // Works.
  let works = 0;
  for (const work of DEMO_WORKS) {
    const clientId = clientIds.get(work.client)!;
    const existing = must("find a demo work", await db().from("works").select("id").eq("client_id", clientId).eq("title", work.title).limit(1)) as { id: string }[];
    if (existing[0]) continue;
    const films = await sourceIds(work.films, "video", FILM_SRC);
    if (!films) throw new Error(`The film of "${work.title}" could not be found.`);
    const saved = await saveWork({
      id: null,
      clientId,
      title: work.title,
      category: work.category,
      shotOn: work.shotOn,
      stage: work.stage,
      note: work.note,
      photos: await photoIds(work.photos),
      films,
    });
    if (!saved.ok) throw new Error(`Could not add "${work.title}": ${saved.reason}`);
    // The dates the demo tells: when it was made and, for a delivered work, the day it was delivered.
    must("date a demo work", await db().from("works").update({ created_at: ago(24 * work.daysAgo), ...(work.deliveredOn ? { delivered_on: work.deliveredOn } : {}) }).eq("id", saved.id));
    works += 1;
  }
  log.push(`Works: ${works} added.`);

  // Reservations.
  let reservations = 0;
  for (const item of DEMO_RESERVATIONS) {
    const existing = must("find a demo reservation", await db().from("reservations").select("id").eq("name", item.name).eq("phone", item.phone).limit(1)) as { id: string }[];
    if (existing[0]) continue;
    const result = await addReservation(
      { name: item.name, address: item.address, phone: item.phone, sessionType: item.sessionType, dates: [item.date], timeSlot: item.timeSlot, poses: [], notes: item.notes },
      item.status === "confirmed" ? "confirmed" : "new",
    );
    if (!result.ok) {
      log.push(`Reservation of ${item.name}: skipped (${result.reason} on ${result.dates.join(", ")}).`);
      continue;
    }
    must(
      "date a demo reservation",
      await db().from("reservations").update({ created_at: ago(item.hoursAgo), ...(item.status === "confirmed" ? { accepted_at: ago(item.hoursAgo - 1) } : {}) }).eq("name", item.name).eq("phone", item.phone),
    );
    reservations += 1;
  }
  log.push(`Reservations: ${reservations} added.`);

  // Collaboration requests.
  let requests = 0;
  for (const request of DEMO_COLLAB_REQUESTS) {
    const existing = must("find a demo request", await db().from("collab_requests").select("id").eq("email", request.email).limit(1)) as { id: string }[];
    if (existing[0]) continue;
    const { hoursAgo, ...fields } = request;
    must("add a demo request", await db().from("collab_requests").insert({ ...fields, created_at: ago(hoursAgo) }));
    requests += 1;
  }
  log.push(`Collaboration requests: ${requests} added.`);

  return log;
}

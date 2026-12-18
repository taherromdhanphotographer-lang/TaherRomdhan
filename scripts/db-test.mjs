// Tests the app's database layer (lib/store) against the real database: every read and write the dashboards and the public site make.
// It makes its own test rows (every name starts with "zz") and deletes them again, so it can run on a database that has data.
//
//   npm run db:test
//
// It needs the migrations applied (supabase/README.md). It does not need the seed.

import { randomUUID } from "node:crypto";
import { register } from "node:module";

for (const file of [".env", ".env.local"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // The file is not there: the variables may come from the environment.
  }
}
if (!(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("The database is not set up: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY are needed.");
  process.exit(1);
}

register("./ts-resolve.mjs", import.meta.url);
const clients = await import("../lib/store/clients.ts");
const works = await import("../lib/store/works.ts");
const files = await import("../lib/store/files.ts");
const reservations = await import("../lib/store/reservations.ts");
const site = await import("../lib/store/site.ts");
const { db } = await import("../lib/supabase.ts");
const { PHOTO_LIBRARY } = await import("../lib/content.ts");

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : detail === undefined ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`);
  if (!ok) failures += 1;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const run = Date.now().toString(36).slice(-6);
const USER = `zz.test.${run}`;
const PHONES = [`+999 ${run}1`, `+999 ${run}2`, `+999 ${run}3`, `+999 ${run}4`];
const CATEGORY_A = `ZZ A ${run}`;
const CATEGORY_B = `ZZ B ${run}`;
const GALLERY = `ZZ Gal ${run}`;
const EMAIL = `zz-${run}@example.invalid`;
const DAY = "2099-01-01";
const cleanupKeys = [];

async function main() {
  /* -------------------------------------------------------------- Clients */
  const made = await clients.createClientRecord({ name: "ZZ Test", username: USER, address: "Nowhere 1", phone: "+999 000", collab: "", codeHash: "hash-1" });
  check("a client is added", typeof made === "object" && made.username === USER, made);
  const clientId = made.id;
  check("the same username is refused", (await clients.createClientRecord({ name: "ZZ Again", username: USER, address: "x y z", phone: "+999 001", collab: "", codeHash: "h" })) === "taken");
  check("sign-in finds a client by username", (await clients.findClientByLogin(USER))?.id === clientId);
  check("sign-in finds no one for an unknown name", (await clients.findClientByLogin(`nobody.${run}`)) === null);
  check("a % in a login is not a wildcard", (await clients.findClientByLogin("%")) === null);
  check("a stale session id is no client, not an error", (await clients.getClientRecord("demo-client-claire")) === null);
  check("a client is read by id", (await clients.getClientRecord(clientId))?.codeHash === "hash-1");
  check("an access code is replaced", (await clients.setClientCode(clientId, "hash-2"))?.codeHash === "hash-2");
  check("an unknown client's code is not replaced", (await clients.setClientCode(randomUUID(), "x")) === null);
  check("a client is listed with no works", (await clients.listClientRecords()).find((client) => client.id === clientId)?.works === 0);
  const other = await clients.createClientRecord({ name: "ZZ Other", username: `${USER}b`, address: "x y z", phone: "+999 002", collab: "", codeHash: "h" });
  const otherId = other.id;

  /* ----------------------------------------------------------- Files, works */
  const library = PHOTO_LIBRARY.slice(0, 3).map((photo) => photo.src);
  const libraryIds = await files.sourceIds(library, "image", new Set(library));
  check("library files get ids", Array.isArray(libraryIds) && libraryIds.length === 3 && libraryIds.every(Boolean), libraryIds);
  check("asking again gives the same ids", same(await files.sourceIds(library, "image", new Set(library)), libraryIds));
  check("an unknown address is refused", (await files.sourceIds(["/nope.jpg"], "image", new Set(library))) === null);
  check("an upload address is read for its id", same(await files.sourceIds([`/media/${randomUUID()}.jpg`], "image", new Set()).then((ids) => ids?.length), 1));

  const fileId = randomUUID();
  const key = `${fileId}.jpg`;
  cleanupKeys.push(key);
  const reserved = (await db().rpc("reserve_file", { p_id: fileId, p_storage: "private", p_owner: clientId, p_key: key, p_kind: "image", p_name: "mine.jpg", p_content_type: "image/jpeg", p_size: 1000 })).data;
  check("room is reserved for an upload", reserved?.ok === true, reserved);
  check("a file that is not finished cannot go in a work", (await works.saveWork({ id: null, clientId, title: "ZZ Early", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "", photos: [fileId], films: [] })).reason === "photo_unavailable");
  check("the upload is finished", (await db().rpc("finish_file", { p_id: fileId, p_size: 1000 })).data?.ok === true);

  const upload = `/media/${key}`;
  const photoIds = await files.sourceIds([library[0], upload, library[1]], "image", new Set(library));
  const saved = await works.saveWork({ id: null, clientId, title: "ZZ Work", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "A note", photos: photoIds, films: [] });
  check("a work is created", saved.ok === true, saved);
  const workId = saved.id;

  const mine = await works.worksOfClient(clientId);
  check("the client's works come back", mine.length === 1 && mine[0].id === workId && mine[0].clientId === clientId);
  check("its photographs are in order, uploads and library together", same(mine[0].photos, [library[0], upload, library[1]]), mine[0]?.photos);
  check("its fields are as saved", mine[0]?.title === "ZZ Work" && mine[0].category === "Portraits" && mine[0].shotOn === "2031-03-10" && mine[0].stage === "editing" && mine[0].note === "A note" && mine[0].deliveredOn === null && Array.isArray(mine[0].videos));
  check("its date made is an ISO time", /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(mine[0]?.createdAt ?? ""), mine[0]?.createdAt);

  const everything = await works.allWorks();
  check("the studio's list has the work and its upload", everything.works.some((work) => work.id === workId) && everything.uploads.some((u) => u.id === fileId && u.src === upload && u.name === "mine.jpg" && u.size === 1000 && u.kind === "image"));
  check("library files are not listed as uploads", !everything.uploads.some((u) => library.includes(u.src)));
  check("another client's work is not found", (await works.workOfClient(otherId, workId)) === null);
  check("a work is found by its own client", (await works.workOfClient(clientId, workId))?.id === workId);
  check("a client's id that is not an id finds nothing", (await works.workOfClient("x", workId)) === null && same(await works.worksOfClient("x"), []));

  const stolen = await works.saveWork({ id: null, clientId: otherId, title: "ZZ Stolen", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "", photos: [fileId], films: [] });
  check("another client's file cannot go in a work", stolen.reason === "photo_unavailable", stolen);
  check("an unknown client gets no work", (await works.saveWork({ id: null, clientId: randomUUID(), title: "ZZ", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "", photos: [], films: [] })).reason === "no_client");
  check("an unknown work is not changed", (await works.saveWork({ id: randomUUID(), clientId, title: "ZZ", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "", photos: [], films: [] })).reason === "no_work");
  check("a done work cannot be empty", (await works.saveWork({ id: workId, clientId, title: "ZZ Work", category: "Portraits", shotOn: "2031-03-10", stage: "delivered", note: "", photos: [], films: [] })).reason === "empty");

  const delivered = await works.saveWork({ id: workId, clientId, title: "ZZ Work", category: "Portraits", shotOn: "2031-03-10", stage: "delivered", note: "A note", photos: photoIds, films: [] });
  check("a work is marked as done", delivered.ok === true, delivered);
  const done = (await works.worksOfClient(clientId))[0];
  check("it has its delivery date", done.stage === "delivered" && /^\d{4}-\d\d-\d\d$/.test(done.deliveredOn ?? ""), done);
  await works.saveWork({ id: workId, clientId, title: "ZZ Work", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "A note", photos: photoIds, films: [] });
  check("reopening clears the date", (await works.worksOfClient(clientId))[0].deliveredOn === null);

  // The quota: 1000 bytes are used. With room for 1500, another 1000 does not fit.
  await db().from("clients").update({ quota_bytes: 1500 }).eq("id", clientId);
  const second = randomUUID();
  const refused = (await db().rpc("reserve_file", { p_id: second, p_storage: "private", p_owner: clientId, p_key: `${second}.jpg`, p_kind: "image", p_name: "b.jpg", p_content_type: "image/jpeg", p_size: 1000 })).data;
  check("a file that does not fit in the client's room is refused", refused?.reason === "quota" && refused.used === 1000 && refused.quota === 1500, refused);

  // Taking the upload out of the work deletes it and queues its object.
  await works.saveWork({ id: workId, clientId, title: "ZZ Work", category: "Portraits", shotOn: "2031-03-10", stage: "editing", note: "", photos: [photoIds[0]], films: [] });
  const gone = (await db().from("files").select("id").eq("id", fileId)).data ?? [];
  const queued = (await db().from("storage_cleanup").select("key").eq("key", key)).data ?? [];
  check("a file taken out of its only work is deleted", gone.length === 0);
  check("and its object is queued for deletion", queued.length >= 1);
  check("a library file stays", (await db().from("files").select("id").eq("id", photoIds[0])).data?.length === 1);

  await works.deleteWork(workId);
  check("a work is deleted", (await works.worksOfClient(clientId)).length === 0);
  await works.deleteWork("not-an-id");

  /* --------------------------------------------------------- Reservations */
  let sessionType = "";
  const booking = (n, dates, status) => reservations.addReservation({ name: `ZZ Guest ${n}`, address: "Somewhere 1", phone: PHONES[n], sessionType, dates, timeSlot: "", poses: [], notes: "n" }, status);
  let first;
  try {
    first = await booking(0, [DAY, "2099-01-02"], "new");
  } catch (error) {
    // Migration 6 is not applied: the database still insists on a session type. Say so once, and test the rest with one.
    check("a request with no session type is saved: apply supabase/migrations/20261218100500_session_type_optional.sql", false, error instanceof Error ? error.message : String(error));
    sessionType = "portrait";
    first = await booking(0, [DAY, "2099-01-02"], "new");
  }
  if (sessionType === "") check("a request with no session type is saved (migration 6)", first.ok === true, first);
  const again = await booking(0, ["2099-01-02", "2099-01-03"], "new");
  check("the same person cannot ask for the same day twice", again.ok === false && again.reason === "duplicate" && same(again.dates, ["2099-01-02"]), again);
  await booking(1, [DAY], "new");
  await booking(2, [DAY], "new");

  const listed = (await reservations.listReservations()).filter((item) => item.name.startsWith("ZZ Guest"));
  check("the requests are listed with their days, earliest first", listed.length === 3 && same(listed.find((item) => item.name === "ZZ Guest 0")?.dates, [DAY, "2099-01-02"]) && listed.find((item) => item.name === "ZZ Guest 0")?.preferredDate === DAY, listed);
  check("a request starts as new, not done", listed.every((item) => item.status === "new" && item.done === false && item.acceptedAt === undefined));
  const ids = Object.fromEntries(listed.map((item) => [item.name, item.id]));

  check("the first request is confirmed", (await reservations.updateReservationStatus(ids["ZZ Guest 0"], "confirmed")).ok === true);
  check("the second is confirmed", (await reservations.updateReservationStatus(ids["ZZ Guest 1"], "confirmed")).ok === true);
  const third = await reservations.updateReservationStatus(ids["ZZ Guest 2"], "confirmed");
  check("the third cannot take a full day", third.ok === false && third.reason === "full" && same(third.dates, [DAY]), third);
  const walkIn = await booking(3, [DAY], "confirmed");
  check("a booking for a full day is refused", walkIn.ok === false && walkIn.reason === "full" && same(walkIn.dates, [DAY]), walkIn);
  check("the booked days are counted", (await reservations.getBookedDays(DAY))[DAY] === 2);
  check("only confirmed requests are on the agenda list", (await reservations.listReservations(["confirmed", "canceled"])).filter((item) => item.name.startsWith("ZZ Guest")).length === 2);
  const confirmed = (await reservations.listReservations(["confirmed"])).find((item) => item.id === ids["ZZ Guest 0"]);
  check("a confirmed request records when", /^\d{4}-\d\d-\d\dT/.test(confirmed?.acceptedAt ?? ""), confirmed);
  await reservations.setReservationDone(ids["ZZ Guest 0"], true);
  await reservations.setReservationDone(ids["ZZ Guest 2"], true);
  const afterDone = await reservations.listReservations();
  check("a confirmed session is marked done", afterDone.find((item) => item.id === ids["ZZ Guest 0"])?.done === true);
  check("a request that is not confirmed cannot be done", afterDone.find((item) => item.id === ids["ZZ Guest 2"])?.done === false);
  await reservations.updateReservationStatus(ids["ZZ Guest 1"], "canceled");
  const canceled = (await reservations.listReservations()).find((item) => item.id === ids["ZZ Guest 1"]);
  check("canceling records when and frees the day", canceled?.status === "canceled" && /^\d{4}/.test(canceled.canceledAt ?? "") && (await reservations.getBookedDays(DAY))[DAY] === 1, canceled);
  check("the third can now take the place", (await reservations.updateReservationStatus(ids["ZZ Guest 2"], "confirmed")).ok === true);
  check("an unknown or malformed reservation is missing", (await reservations.updateReservationStatus(randomUUID(), "confirmed")).reason === "missing" && (await reservations.updateReservationStatus("x", "confirmed")).reason === "missing");

  await reservations.addCollabRequest({ name: "ZZ Brand", email: EMAIL, brand: "ZZ", link: "", type: "editorial", timeframe: "soon", message: "m", reference: "" });
  check("a collaboration request is saved", (await reservations.listCollabRequests()).some((request) => request.email === EMAIL && request.status === "new" && /^\d{4}/.test(request.createdAt)));

  /* ---------------------------------------------------------------- Collaborations */
  check("a collaboration category is added", (await site.addCollabCategory(CATEGORY_A)) === "added");
  check("the same name in another case is taken", (await site.addCollabCategory(CATEGORY_A.toLowerCase())) === "taken");
  check("a second category is added", (await site.addCollabCategory(CATEGORY_B)) === "added");
  check("the categories are listed in order", same((await site.listCollabCategories()).slice(-2), [CATEGORY_A, CATEGORY_B]));
  const renamed = `${CATEGORY_A} X`;
  check("a category is renamed", (await site.renameCollabCategory(CATEGORY_A, renamed)) === "renamed");
  check("renaming to the same name changes nothing", (await site.renameCollabCategory(renamed, renamed)) === "same");
  check("renaming an unknown category says so", (await site.renameCollabCategory(`${CATEGORY_A} nope`, "ZZ Q")) === "missing");
  check("renaming onto another's name is refused", (await site.renameCollabCategory(renamed, CATEGORY_B)) === "taken");

  const entry = (title, images) => ({ title, partner: "ZZ Partner", category: renamed, year: "2031", summary: "A summary", images, videos: [] });
  const c1 = await site.saveCollaboration(null, "zz-test-collab-" + run, entry("ZZ One", [{ fileId: libraryIds[0], alt: "first" }, { fileId: libraryIds[1], alt: "second" }]));
  check("a collaboration is added", c1.ok === true && c1.slug === `zz-test-collab-${run}`, c1);
  const c2 = await site.saveCollaboration(null, "zz-test-collab-" + run, entry("ZZ Two", [{ fileId: libraryIds[2], alt: "third" }]));
  check("a repeated address gets a number", c2.ok === true && c2.slug === `zz-test-collab-${run}-2`, c2);

  let listing = await site.listCollaborations();
  const first1 = listing.collaborations.findIndex((item) => item.slug === c1.slug);
  const first2 = listing.collaborations.findIndex((item) => item.slug === c2.slug);
  check("the newest goes first", first2 === 0 && first1 === 1, [first1, first2]);
  const one = listing.collaborations[first1];
  check("a collaboration comes back whole", one.title === "ZZ One" && one.category === renamed && one.year === "2031" && one.src === library[0] && one.alt === "first" && same(one.images, [{ src: library[0], alt: "first" }, { src: library[1], alt: "second" }]) && one.videos === undefined && same(one.credits, []) && same(one.story, []) && one.quote === undefined, one);

  const changed = await site.saveCollaboration(c1.slug, "x", entry("ZZ One!", [{ fileId: libraryIds[1], alt: "only" }]));
  check("a collaboration is changed", changed.ok === true && changed.slug === c1.slug, changed);
  listing = await site.listCollaborations();
  check("the change shows, with the photographs it now holds", same(listing.collaborations.find((item) => item.slug === c1.slug)?.images, [{ src: library[1], alt: "only" }]) && listing.collaborations.find((item) => item.slug === c1.slug)?.title === "ZZ One!");
  check("an unknown collaboration is not changed", (await site.saveCollaboration("zz-nope", "x", entry("ZZ", [{ fileId: libraryIds[0], alt: "a" }]))).reason === "no_collab");
  check("an unknown category is refused", (await site.saveCollaboration(null, "zz-x", { ...entry("ZZ", [{ fileId: libraryIds[0], alt: "a" }]), category: "ZZ Nope" })).reason === "no_category");
  check("a collaboration needs a photograph", (await site.saveCollaboration(null, "zz-x", entry("ZZ", []))).reason === "no_images");
  check("a file that is not there is refused", (await site.saveCollaboration(null, "zz-x", entry("ZZ", [{ fileId: randomUUID(), alt: "a" }]))).reason === "file_unavailable");

  await site.moveCollaboration(c1.slug, -1);
  listing = await site.listCollaborations();
  check("a collaboration moves up", listing.collaborations[0].slug === c1.slug && listing.collaborations[1].slug === c2.slug, listing.collaborations.slice(0, 2).map((item) => item.slug));
  check("and the first cannot move up", (await site.moveCollaboration(c1.slug, -1)) === undefined);

  const blocked = await site.deleteCollabCategory(renamed);
  check("a category with collaborations in it is not deleted", typeof blocked === "object" && blocked.inside === 2, blocked);
  await site.deleteCollaboration(c1.slug);
  await site.deleteCollaboration(c2.slug);
  check("collaborations are deleted", !(await site.listCollaborations()).collaborations.some((item) => item.slug === c1.slug || item.slug === c2.slug));
  check("an empty category is deleted", (await site.deleteCollabCategory(renamed)) === "deleted");
  check("an unknown category cannot be deleted", (await site.deleteCollabCategory(renamed)) === "missing");

  /* -------------------------------------------------------------------- Gallery */
  check("a gallery category is added", (await site.saveGalleryCategory("", GALLERY, 100)) === "ok");
  check("the same name is refused", (await site.saveGalleryCategory("", GALLERY.toLowerCase(), 100)) === "duplicate");
  check("a category may not be added past the limit", (await site.saveGalleryCategory("", `${GALLERY} 2`, 0)) === "full");
  let gallery = await site.listGallery();
  const category = gallery.find((item) => item.name === GALLERY);
  check("it is listed, empty", category && category.projects.length === 0, gallery.map((item) => item.name));
  check("renaming an unknown category says so", (await site.saveGalleryCategory(randomUUID(), "ZZ Q", 100)) === "missing");
  const renamedGallery = `${GALLERY} X`;
  check("a gallery category is renamed", (await site.saveGalleryCategory(category.id, renamedGallery, 100)) === "ok");

  const project = (id, title, images, categoryId = category.id) => site.saveGalleryProject({ id, categoryId, title, images, projectLimit: 40 });
  check("a project is added", (await project("", "ZZ P1", [{ fileId: libraryIds[0], alt: "a" }, { fileId: libraryIds[1], alt: "b" }])) === "ok");
  check("a second project is added after it", (await project("", "ZZ P2", [{ fileId: libraryIds[2], alt: "c" }])) === "ok");
  gallery = await site.listGallery();
  const mineGallery = gallery.find((item) => item.id === category.id);
  check("projects come back in order, with their photographs", same(mineGallery?.projects.map((item) => item.title), ["ZZ P1", "ZZ P2"]) && same(mineGallery.projects[0].images, [{ src: library[0], alt: "a" }, { src: library[1], alt: "b" }]), mineGallery);
  const p1 = mineGallery.projects[0].id;
  const p2 = mineGallery.projects[1].id;
  await site.moveGalleryProject(p2, -1);
  check("a project moves up", same((await site.listGallery()).find((item) => item.id === category.id)?.projects.map((item) => item.title), ["ZZ P2", "ZZ P1"]));
  check("a project is changed: title and photographs", (await project(p1, "ZZ P1!", [{ fileId: libraryIds[1], alt: "b" }, { fileId: libraryIds[0], alt: "a" }])) === "ok");
  check("the change shows", same((await site.listGallery()).find((item) => item.id === category.id)?.projects.find((item) => item.id === p1)?.images.map((image) => image.src), [library[1], library[0]]));
  check("an unknown category is refused", (await project("", "ZZ P3", [{ fileId: libraryIds[0], alt: "a" }], randomUUID())) === "no-category");
  check("an unknown project is refused", (await project(randomUUID(), "ZZ P3", [{ fileId: libraryIds[0], alt: "a" }])) === "missing");
  const before = (await site.listGallery()).find((item) => item.id === category.id)?.projects.length;
  check("a photograph that is not there is refused", (await project("", "ZZ P3", [{ fileId: randomUUID(), alt: "a" }])) === "photo");
  check("and leaves no project behind", (await site.listGallery()).find((item) => item.id === category.id)?.projects.length === before);
  check("a category cannot take more projects than its limit", (await site.saveGalleryProject({ id: "", categoryId: category.id, title: "ZZ P4", images: [{ fileId: libraryIds[0], alt: "a" }], projectLimit: 2 })) === "full");

  const secondCategory = "ZZ Gal2 " + run;
  await site.saveGalleryCategory("", secondCategory, 100);
  const target = (await site.listGallery()).find((item) => item.name === secondCategory);
  check("a project moves to another category", (await project(p1, "ZZ P1!", [{ fileId: libraryIds[1], alt: "b" }], target.id)) === "ok" && (await site.listGallery()).find((item) => item.id === target.id)?.projects.some((item) => item.id === p1));
  await site.moveGalleryCategory(target.id, -1);
  const order = (await site.listGallery()).map((item) => item.id);
  check("a gallery category moves", order.indexOf(target.id) < order.indexOf(category.id));

  await site.deleteGalleryProject(p2);
  check("a project is deleted", !(await site.listGallery()).some((item) => item.projects.some((entry2) => entry2.id === p2)));
  await site.deleteGalleryCategory(target.id);
  await site.deleteGalleryCategory(category.id);
  check("gallery categories are deleted, with their projects", !(await site.listGallery()).some((item) => item.id === category.id || item.id === target.id));

  /* ---------------------------------------------------------------- Clean-up */
  await clients.deleteClientRecord(otherId);
  await clients.deleteClientRecord(clientId);
  check("a client is deleted", (await clients.getClientRecord(clientId)) === null);
}

async function cleanup() {
  const tolerate = async (promise) => {
    try {
      await promise;
    } catch {
      // Best effort: whatever is left carries "zz" in its name.
    }
  };
  await tolerate(db().from("clients").delete().like("username", "zz.test.%"));
  await tolerate(db().from("reservations").delete().like("name", "ZZ Guest %"));
  await tolerate(db().from("collab_requests").delete().eq("email", EMAIL));
  await tolerate(db().from("collaborations").delete().like("slug", "zz-test-collab-%"));
  await tolerate(db().from("collab_categories").delete().like("name", "ZZ %"));
  await tolerate(db().from("gallery_categories").delete().like("name", "ZZ Gal%"));
  // Objects queued for deletion by this run: there is nothing behind them.
  if (cleanupKeys.length > 0) await tolerate(db().from("storage_cleanup").delete().in("key", cleanupKeys));
}

try {
  await main();
} catch (error) {
  check("no unexpected error", false, error instanceof Error ? error.stack : String(error));
} finally {
  await cleanup();
}

console.log(failures === 0 ? "\nAll checks passed. The test's own rows were deleted." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);

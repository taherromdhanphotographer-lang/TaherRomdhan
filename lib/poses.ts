/**
 * The poses a client can pick in step 3 of the reservation. Shared by the booking dialog (to draw
 * the choices), the reservation API (to check what it receives) and the studio dashboard (to show
 * what a client picked), so nothing in here is secret.
 *
 * Every pose is one illustration in `public/poses/<id>.webp`. A reservation stores only the ids, so
 * an id must never change once it has been used: rename the `title`, not the `id`. To add a pose,
 * put its picture in `public/poses/` and add a line below; to retire one, delete the line (older
 * reservations that picked it simply stop showing it).
 */

export type PoseGroup = "couple" | "bride";

export type Pose = { id: string; title: string; group: PoseGroup };

/** The filter tabs of the step, in order. */
export const POSE_GROUPS: readonly { id: PoseGroup; label: string }[] = [
  { id: "couple", label: "Couple" },
  { id: "bride", label: "Bride" },
];

export const POSES: readonly Pose[] = [
  { id: "couple-standing-kiss", title: "Standing kiss", group: "couple" },
  { id: "couple-close-embrace", title: "Close embrace", group: "couple" },
  { id: "couple-tender-kiss", title: "Tender kiss", group: "couple" },
  { id: "couple-hand-on-cheek", title: "Hand on cheek", group: "couple" },
  { id: "couple-forehead-to-forehead", title: "Forehead to forehead", group: "couple" },
  { id: "couple-arms-around-neck", title: "Arms around his neck", group: "couple" },
  { id: "couple-leg-up-hug", title: "Hug, heel lifted", group: "couple" },
  { id: "couple-kiss-leg-lifted", title: "Kiss, leg lifted", group: "couple" },
  { id: "couple-lift-kiss", title: "Lift and kiss", group: "couple" },
  { id: "couple-lift-bouquet-raised", title: "Lift, bouquet raised", group: "couple" },
  { id: "couple-dip-leg-up", title: "Dip, leg raised", group: "couple" },
  { id: "couple-dip-bouquet", title: "Dip with bouquet", group: "couple" },
  { id: "couple-twirl", title: "Twirl", group: "couple" },
  { id: "couple-hand-in-hand", title: "Hand in hand", group: "couple" },
  { id: "couple-side-by-side", title: "Walking side by side", group: "couple" },
  { id: "couple-back-to-back", title: "Back to back", group: "couple" },
  { id: "couple-arms-crossed-leaning", title: "Leaning on his arm", group: "couple" },
  { id: "couple-leaning-in", title: "Leaning in", group: "couple" },
  { id: "couple-standing-embrace-bouquet", title: "Embrace with bouquet", group: "couple" },
  { id: "couple-back-view", title: "Embrace, back view", group: "couple" },
  { id: "couple-bouquet-raised", title: "Bouquet raised high", group: "couple" },
  { id: "couple-kneeling", title: "Kneeling, kiss on the hand", group: "couple" },
  { id: "couple-seated-head-on-shoulder", title: "Seated, head on his shoulder", group: "couple" },
  { id: "couple-seated-face-to-face", title: "Seated, face to face", group: "couple" },
  { id: "couple-seated-and-standing", title: "Seated and standing", group: "couple" },
  { id: "couple-seated-held-close", title: "Seated, held close", group: "couple" },
  { id: "couple-seated-on-floor", title: "Seated on the floor", group: "couple" },
  { id: "couple-seated-on-floor-veil", title: "Seated on the floor, veil", group: "couple" },
  { id: "couple-veil-in-the-wind", title: "Veil in the wind", group: "couple" },
  { id: "couple-veil-back-view", title: "Veil, back view", group: "couple" },

  { id: "bride-standing-bouquet", title: "Standing, bouquet low", group: "bride" },
  { id: "bride-heel-lifted", title: "Heel lifted", group: "bride" },
  { id: "bride-skirt-in-hand", title: "Skirt in hand", group: "bride" },
  { id: "bride-back-view", title: "Back view", group: "bride" },
  { id: "bride-side-slit", title: "Side slit", group: "bride" },
  { id: "bride-hand-at-neckline", title: "Hand at the neckline", group: "bride" },
  { id: "bride-hands-together", title: "Hands together", group: "bride" },
  { id: "bride-bouquet-at-chest", title: "Bouquet at the chest", group: "bride" },
  { id: "bride-seated-chin-in-hand", title: "Seated, chin in hand", group: "bride" },
  { id: "bride-ball-gown", title: "Ball gown and veil", group: "bride" },
];

const BY_ID = new Map(POSES.map((pose) => [pose.id, pose]));

export const poseById = (id: string): Pose | undefined => BY_ID.get(id);

/** Where a pose's picture is served from. */
export const poseSrc = (id: string) => `/poses/${id}.webp`;

/** How many poses a group holds (the filter tabs show it). */
export const poseCount = (group: PoseGroup | "all") =>
  group === "all" ? POSES.length : POSES.filter((pose) => pose.group === group).length;

/**
 * The poses a reservation holds, in the order they were picked and without repeats. Ids that are no
 * longer in the catalog are left out, so retiring a pose never breaks an old reservation.
 */
export function posesOf(ids: readonly string[] | undefined): Pose[] {
  const seen = new Set<string>();
  const poses: Pose[] = [];
  for (const id of ids ?? []) {
    const pose = BY_ID.get(id);
    if (pose && !seen.has(id)) {
      seen.add(id);
      poses.push(pose);
    }
  }
  return poses;
}

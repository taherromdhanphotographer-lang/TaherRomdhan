import "server-only";
import { addDays, utcISO } from "./availability";
import { PHOTO_LIBRARY } from "./content";
import type { ClientRecord, Db, WorkRecord } from "./dashboard";
import { hashSecret, normalizeCode } from "./secrets";

/**
 * DEMO DATA, for development only: lib/db.ts seeds it the first time it finds no data file, and
 * never in production. It gives both dashboards something to show.
 *
 * Demo clients sign in at /login ("Client area") with their email and access code below. Real
 * clients get a random code from the studio dashboard, shown once when it is created.
 */
export const DEMO_CLIENTS = [
  { id: "demo-client-claire", name: "Claire Beaumont", email: "claire.beaumont@example.com", company: "Avenor", code: "CLAIRE-DEMO" },
  { id: "demo-client-ines", name: "Ines Ben Salah", email: "ines.bensalah@example.com", company: "", code: "INES-DEMO" },
  { id: "demo-client-julian", name: "Julian Vance", email: "julian.vance@example.com", company: "Stonehaven", code: "JULIAN-DEMO" },
] as const;

const photos = (...indexes: number[]) => indexes.map((index) => PHOTO_LIBRARY[index].src);

export function seedDb(): Db {
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

  const clients: ClientRecord[] = DEMO_CLIENTS.map((client, index) => ({
    id: client.id,
    name: client.name,
    email: client.email,
    company: client.company,
    codeHash: hashSecret(normalizeCode(client.code)),
    createdAt: ago(24 * 90 - index * 24),
  }));

  const works: WorkRecord[] = [
    {
      id: "demo-work-avenor-autumn",
      clientId: "demo-client-claire",
      title: "Avenor Autumn Campaign",
      category: "Brand campaign",
      shotOn: "2026-10-14",
      stage: "delivered",
      note: "Thank you for such a generous brief, Claire. The black-and-gold set was a joy to light. Every frame is yours to use across print and social.",
      photos: photos(8, 9, 15, 16, 17, 18),
      // The example video (public/videos/sample-film.mp4), so the client area has a video tile to show.
      videos: ["/videos/sample-film.mp4"],
      createdAt: ago(24 * 50),
      deliveredOn: "2026-11-06",
    },
    {
      id: "demo-work-team-portraits",
      clientId: "demo-client-claire",
      title: "Team Portraits",
      category: "Portraits",
      shotOn: "2026-11-20",
      stage: "editing",
      note: "",
      photos: [],
      createdAt: ago(24 * 12),
      deliveredOn: null,
    },
    {
      id: "demo-work-hammamet-wedding",
      clientId: "demo-client-ines",
      title: "Wedding Day, Hammamet",
      category: "Weddings",
      shotOn: "2026-09-12",
      stage: "delivered",
      note: "What a day. I hope these bring it all back: the quiet moments between the big ones are my favourites.",
      photos: photos(0, 1, 2, 3, 4, 5, 6, 7),
      createdAt: ago(24 * 80),
      deliveredOn: "2026-10-02",
    },
    {
      id: "demo-work-engagement",
      clientId: "demo-client-ines",
      title: "Engagement Session",
      category: "Portraits",
      shotOn: "2026-06-03",
      stage: "delivered",
      note: "A golden-hour walk through the garden, exactly as planned.",
      photos: photos(14, 10, 11, 13, 12),
      createdAt: ago(24 * 170),
      deliveredOn: "2026-06-20",
    },
    {
      id: "demo-work-stonehaven",
      clientId: "demo-client-julian",
      title: "Stonehaven Pavilion",
      category: "Architecture",
      shotOn: "2026-11-28",
      stage: "shot",
      note: "",
      photos: [],
      createdAt: ago(24 * 8),
      deliveredOn: null,
    },
  ];

  // A few entries for the schedule, a little ahead of today, so the calendar is not empty.
  const day = (offset: number) => addDays(utcISO(new Date(now)), offset);

  return {
    clients,
    works,
    events: [
      {
        id: "demo-event-edit-portraits",
        title: "Edit the team portraits",
        kind: "editing",
        date: day(1),
        start: "09:00",
        end: "13:00",
        clientId: "demo-client-claire",
        place: "Studio",
        notes: "Select, retouch and export the final frames.",
        done: false,
        createdAt: ago(30),
      },
      {
        id: "demo-event-call-julian",
        title: "Call with Julian Vance",
        kind: "meeting",
        date: day(2),
        start: "10:30",
        end: "11:00",
        clientId: "demo-client-julian",
        place: "Phone",
        notes: "Agree the delivery date for the Stonehaven gallery.",
        done: false,
        createdAt: ago(28),
      },
      {
        id: "demo-event-restaurant",
        title: "Restaurant interior shoot",
        kind: "shoot",
        date: day(5),
        start: "14:00",
        end: "17:00",
        clientId: "",
        place: "Tunis",
        notes: "Bring the wide lens and a tripod.",
        done: false,
        createdAt: ago(26),
      },
      {
        id: "demo-event-deliver-stonehaven",
        title: "Deliver the Stonehaven gallery",
        kind: "delivery",
        date: day(9),
        start: "",
        end: "",
        clientId: "demo-client-julian",
        place: "",
        notes: "",
        done: false,
        createdAt: ago(24),
      },
    ],
    reservations: [
      {
        id: "demo-reservation-1",
        name: "Sofia Marchetti",
        address: "Via Garibaldi 14, Milan",
        phone: "+39 333 123 4567",
        sessionType: "portrait",
        preferredDate: "2027-01-17",
        // Visitors only choose a day now: the time is agreed with them afterwards.
        timeSlot: "",
        notes: "A portrait session for my 30th birthday, ideally outdoors.",
        status: "new",
        createdAt: ago(3),
      },
      {
        id: "demo-reservation-2",
        name: "Karim Trabelsi",
        address: "Rue de la Liberté 8, Tunis",
        phone: "+216 98 765 432",
        sessionType: "editorial",
        preferredDate: "2027-02-04",
        timeSlot: "morning",
        notes: "Lookbook for a small menswear label. Eight looks, one location.",
        status: "new",
        createdAt: ago(20),
      },
      {
        id: "demo-reservation-3",
        name: "Amel Jaziri",
        address: "Avenue Habib Bourguiba 52, Gafsa",
        phone: "+216 22 345 678",
        sessionType: "architectural",
        preferredDate: "2026-12-19",
        timeSlot: "afternoon",
        notes: "Our new restaurant interior, before opening.",
        status: "confirmed",
        createdAt: ago(24 * 6),
      },
    ],
    collabs: [
      {
        id: "demo-collab-1",
        name: "Leïla Ferchichi",
        email: "leila@maisonlune.example",
        brand: "Maison Lune",
        link: "@maisonlune",
        type: "editorial",
        timeframe: "soon",
        message: "We are launching a bridal capsule in spring and loved the Turquoise Collection. Could we talk about a shoot in the same spirit?",
        reference: "turquoise-collection",
        status: "new",
        createdAt: ago(7),
      },
      {
        id: "demo-collab-2",
        name: "Marc Dubois",
        email: "marc@palaisdesroses.example",
        brand: "Palais des Roses",
        link: "palaisdesroses.example",
        type: "venue",
        timeframe: "year",
        message: "A heritage guesthouse looking for a portrait series for our new website, a little like Nuit des Arcades.",
        reference: "nuit-des-arcades",
        status: "new",
        createdAt: ago(30),
      },
      {
        id: "demo-collab-3",
        name: "Yasmine Khelifi",
        email: "yasmine@studiokhelifi.example",
        brand: "Studio Khelifi",
        link: "",
        type: "artist",
        timeframe: "flexible",
        message: "I am a ceramicist and would love to trade work for a still-life series. No deadline.",
        reference: "",
        status: "replied",
        createdAt: ago(24 * 9),
      },
    ],
  };
}

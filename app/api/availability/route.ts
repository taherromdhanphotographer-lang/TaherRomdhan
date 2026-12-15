import { connection, NextResponse } from "next/server";
import { DAY_CAPACITY, addDays, utcISO } from "@/lib/availability";
import { getBookedDays } from "@/lib/db";

/**
 * How many reservations hold each upcoming day, for the booking calendar: `{ capacity: 2, booked: { "2026-12-12": 1 } }`.
 * Days nobody holds are left out. Only counts leave the server, never a name or an email.
 */
export async function GET() {
  // With Cache Components a GET handler is prerendered unless it reads request-time data. This answer
  // changes with every reservation, so it must be built per request, never frozen at build time.
  await connection();

  try {
    const booked = await getBookedDays();
    // A day or two back, to cover time zones; older days can never be booked again.
    const from = addDays(utcISO(new Date()), -1);
    const upcoming = Object.fromEntries(Object.entries(booked).filter(([day]) => day >= from));
    return NextResponse.json({ capacity: DAY_CAPACITY, booked: upcoming }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[availability] could not read the bookings", error);
    return NextResponse.json({ error: "Availability is not available right now." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

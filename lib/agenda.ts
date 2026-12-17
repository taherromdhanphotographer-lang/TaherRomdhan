import type { ScheduleBooking } from "./dal";
import { reservationDates, type ReservationRecord } from "./dashboard";

/**
 * The agenda is made of the bookings the studio has accepted, and the ones it accepted and then canceled.
 * A request that is still waiting, or was rejected, was never booked, so it is not on the agenda.
 */
export const isOnAgenda = (item: ReservationRecord) => item.status === "confirmed" || item.status === "canceled";

/** A reservation as the agenda shows it: where it stands (still to do, done, or canceled) and when it changed. */
export function toScheduleBooking(item: ReservationRecord): ScheduleBooking {
  return {
    id: item.id,
    name: item.name,
    phone: item.phone,
    email: item.email ?? "",
    address: item.address,
    sessionType: item.sessionType,
    dates: reservationDates(item),
    timeSlot: item.timeSlot,
    notes: item.notes,
    poses: item.poses ?? [],
    acceptedAt: item.acceptedAt ?? "",
    canceledAt: item.canceledAt ?? "",
    state: item.status === "canceled" ? "canceled" : item.done === true ? "done" : "booked",
  };
}

/**
 * The bookings of each day. A booking for several days appears on each of them.
 *
 * A canceled booking stays on its date, marked as canceled, until another booking is accepted for that date
 * after it was canceled: that one takes its place and the canceled one leaves the agenda.
 */
export function bookingsByDate(bookings: readonly ScheduleBooking[]): Map<string, ScheduleBooking[]> {
  const map = new Map<string, ScheduleBooking[]>();
  for (const booking of bookings) {
    for (const date of booking.dates) {
      const list = map.get(date);
      if (list) list.push(booking);
      else map.set(date, [booking]);
    }
  }
  for (const [date, list] of map) {
    const live = list.filter((booking) => booking.state !== "canceled");
    map.set(
      date,
      list.filter((booking) => booking.state !== "canceled" || !live.some((other) => other.acceptedAt > booking.canceledAt)),
    );
  }
  return map;
}

import type { Metadata } from "next";
import ScheduleBoard from "@/components/ScheduleBoard";
import { getSchedule } from "@/lib/dal";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage() {
  return <ScheduleBoard {...(await getSchedule())} />;
}

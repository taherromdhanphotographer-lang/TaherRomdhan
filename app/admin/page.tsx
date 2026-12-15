import type { Metadata } from "next";
import Link from "next/link";
import { COLLAB_TYPES } from "@/lib/content";
import { getAdminOverview } from "@/lib/dal";
import { STAGES, formatDate, formatLongDate, initials, reservationDates, timeAgo, type StageId } from "@/lib/dashboard";
import styles from "@/components/Dash.module.css";
import local from "@/components/AdminOverview.module.css";

export const metadata: Metadata = { title: "Overview" };

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The tone of a status pill (see Dash.module.css): a work that is delivered is done, the rest is in motion. */
const STAGE_TONE: Record<StageId, string> = { booked: "muted", shot: "new", editing: "new", delivered: "good" };

export default async function AdminOverviewPage() {
  const { now, counts, waiting, inProgress, upcoming } = await getAdminOverview();

  const today = new Date(now).toISOString().slice(0, 10);
  const dayLabel = (date: string) => (date === today ? "Today" : formatDate(date));

  const stages = STAGES.map((stage) => ({
    ...stage,
    count: stage.id === "delivered" ? counts.delivered : inProgress.filter((work) => work.stage === stage.id).length,
  }));

  // The schedule only sends the next few entries, so a full list reads "5+" rather than claiming to be the total.
  const comingUp = upcoming.length >= 5 ? "5+" : String(upcoming.length);

  const stats = [
    {
      label: "New reservations",
      value: String(counts.newReservations),
      hint: counts.newReservations === 0 ? "All answered" : "Waiting for an answer",
      href: "/admin/requests",
      hot: counts.newReservations > 0,
    },
    {
      label: "New collaborations",
      value: String(counts.newCollabs),
      hint: counts.newCollabs === 0 ? "All answered" : "Waiting for an answer",
      href: "/admin/requests",
      hot: counts.newCollabs > 0,
    },
    {
      label: "Coming up",
      value: comingUp,
      hint: upcoming[0] ? `Next: ${dayLabel(upcoming[0].date)}` : "Nothing planned",
      href: "/admin/schedule",
      hot: false,
    },
    {
      label: "Clients",
      value: String(counts.clients),
      hint: plural(counts.photos, "photo") + " in their works",
      href: "/admin/clients",
      hot: false,
    },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div className={styles.headText}>
          <p className="mono eyebrow">Studio</p>
          <h1 className={styles.title}>Overview</h1>
          <p className={styles.sub}>
            Welcome back. It is {formatLongDate(today)}
            {waiting.length === 0 ? ", and every request has been answered." : `, and ${plural(waiting.length, "request")} ${waiting.length === 1 ? "is" : "are"} waiting for you.`}
          </p>
        </div>
        <div className={styles.btnRow}>
          <Link href="/admin/schedule" className={styles.btn}>
            Open the schedule
          </Link>
          <Link href="/admin/requests" className={`${styles.btn} ${styles.btnPrimary}`}>
            Review requests
          </Link>
        </div>
      </header>

      <ul className={local.stats} aria-label="At a glance">
        {stats.map((stat) => (
          <li key={stat.label}>
            <Link href={stat.href} className={`${styles.card} ${local.stat}`} data-hot={stat.hot ? "" : undefined}>
              <span className={`mono eyebrow ${local.statLabel}`}>{stat.label}</span>
              <span className={local.statValue}>{stat.value}</span>
              <span className={local.statHint}>{stat.hint}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className={styles.section} aria-labelledby="pipeline">
        <div className={styles.sectionHead}>
          <h2 id="pipeline" className={styles.h2}>
            Works by stage
          </h2>
          <Link href="/admin/works" className={styles.textLink}>
            All works
          </Link>
        </div>
        <ul className={`${styles.card} ${local.pipeline}`}>
          {stages.map((stage) => (
            <li key={stage.id}>
              <Link href={`/admin/works#stage-${stage.id}`} className={local.stage}>
                <span className={local.stageCount}>{stage.count}</span>
                <span className={`mono ${local.stageLabel}`}>{stage.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className={local.columns}>
        <section className={styles.section} aria-labelledby="waiting">
          <div className={styles.sectionHead}>
            <h2 id="waiting" className={styles.h2}>
              Latest requests
            </h2>
            <Link href="/admin/requests" className={styles.textLink}>
              All requests
            </Link>
          </div>
          {waiting.length === 0 ? (
            <div className={`${styles.card} ${styles.empty}`}>
              <p className={styles.emptyTitle}>All caught up</p>
              <p className={styles.emptyText}>New reservations and collaboration proposals will appear here as they arrive.</p>
            </div>
          ) : (
            <ul className={`${styles.card} ${local.list}`}>
              {waiting.slice(0, 5).map((entry) => {
                const days = entry.kind === "reservation" ? reservationDates(entry.item) : [];
                const subject =
                  entry.kind === "reservation"
                    ? `Reservation · ${formatDate(days[0])}${days.length > 1 ? ` +${days.length - 1}` : ""}`
                    : `Collaboration · ${entry.item.brand || COLLAB_TYPES.find((type) => type.value === entry.item.type)?.label || "Proposal"}`;
                return (
                  <li key={`${entry.kind}-${entry.item.id}`}>
                    <Link href="/admin/requests" className={local.item}>
                      <span className={styles.avatar} aria-hidden="true">
                        {initials(entry.item.name)}
                      </span>
                      <span className={local.itemText}>
                        <span className={local.itemTitle}>{entry.item.name}</span>
                        <span className={local.itemMeta}>
                          {subject} · {timeAgo(entry.item.createdAt, now)}
                        </span>
                      </span>
                      <span className={`mono ${styles.pill}`} data-tone="new">
                        new
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className={styles.section} aria-labelledby="coming-up">
          <div className={styles.sectionHead}>
            <h2 id="coming-up" className={styles.h2}>
              Coming up
            </h2>
            <Link href="/admin/schedule" className={styles.textLink}>
              Schedule
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <div className={`${styles.card} ${styles.empty}`}>
              <p className={styles.emptyTitle}>Nothing planned</p>
              <p className={styles.emptyText}>Confirmed bookings and the entries you add to the schedule show up here.</p>
            </div>
          ) : (
            <ul className={`${styles.card} ${local.list}`}>
              {upcoming.map((item) => (
                <li key={item.key}>
                  <Link href="/admin/schedule" className={local.item}>
                    <span className={`mono ${local.date}`}>{dayLabel(item.date)}</span>
                    <span className={local.itemText}>
                      <span className={local.itemTitle}>{item.title}</span>
                      <span className={local.itemMeta}>{item.meta}</span>
                    </span>
                    <span className={`mono ${local.time}`}>{item.time}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={styles.section} aria-labelledby="in-progress">
        <div className={styles.sectionHead}>
          <h2 id="in-progress" className={styles.h2}>
            Works in progress
          </h2>
          <Link href="/admin/works" className={styles.textLink}>
            Manage works
          </Link>
        </div>
        {inProgress.length === 0 ? (
          <div className={`${styles.card} ${styles.empty}`}>
            <p className={styles.emptyTitle}>No work in progress</p>
            <p className={styles.emptyText}>Create a work for a client when a session is booked, and follow it from the shoot to the delivered gallery.</p>
          </div>
        ) : (
          <ul className={`${styles.card} ${local.list}`}>
            {inProgress.slice(0, 6).map((work) => (
              <li key={work.id}>
                <Link href={`/admin/works#stage-${work.stage}`} className={local.item}>
                  <span className={local.itemText}>
                    <span className={local.itemTitle}>{work.title}</span>
                    <span className={local.itemMeta}>
                      {work.clientName} · {work.category} · {formatDate(work.shotOn)}
                    </span>
                  </span>
                  <span className={`mono ${styles.pill}`} data-tone={STAGE_TONE[work.stage]}>
                    {STAGES.find((stage) => stage.id === work.stage)?.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {inProgress.length > 6 && <p className={local.more}>And {plural(inProgress.length - 6, "more work")} in progress.</p>}
      </section>
    </div>
  );
}

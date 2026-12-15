import type { SocialName } from "@/lib/content";

/** Small line icons for the social links. They inherit the surrounding text colour. */
export default function SocialIcon({ name }: { name: SocialName }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "instagram" && (
        <>
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M17.5 6.5h.01" />
        </>
      )}
      {name === "facebook" && <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />}
      {name === "youtube" && (
        <>
          <path d="M22.5 6.4a2.8 2.8 0 0 0-1.9-2C18.9 4 12 4 12 4s-6.9 0-8.6.4a2.8 2.8 0 0 0-1.9 2A29 29 0 0 0 1 11.8a29 29 0 0 0 .5 5.3 2.8 2.8 0 0 0 1.9 2c1.7.4 8.6.4 8.6.4s6.9 0 8.6-.4a2.8 2.8 0 0 0 1.9-2 29 29 0 0 0 .5-5.3 29 29 0 0 0-.5-5.4z" />
          <path d="m9.75 15 5.75-3.25L9.75 8.5z" />
        </>
      )}
      {name === "x" && (
        <>
          <path d="M4 4l11.733 16H20L8.267 4z" />
          <path d="M4 20l6.768-6.768m2.46-2.46L20 4" />
        </>
      )}
    </svg>
  );
}

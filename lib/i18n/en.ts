/**
 * The English copy of the two translated pages (the home page and the collaborations page), and the
 * shape every other language has to follow: `ar.ts` must have exactly the same keys, or the build fails.
 *
 * What is NOT here: the studio's own content (gallery projects, collaborations, their categories and photo
 * descriptions). The studio writes those in the dashboard, so they show as written in every language. The
 * testimonials are the exception: they live in lib/content.ts, with their translation beside them.
 *
 * `{n}`, `{title}`… are holes the components fill in (see fill() and plural() in ./format).
 */

import { forms } from "./format";

export const en = {
  brand: {
    name: "Taher Romdhan",
  },

  meta: {
    home: {
      title: "Taher Romdhan — Editorial & Portrait Photographer",
      description:
        "Fine-art portraiture, architectural studies, and brand campaigns photographed on medium-format film and digital in Paris and worldwide.",
    },
    collab: {
      title: "Bon Plan — Taher Romdhan",
      description:
        "Bon plan: the brands, designers, venues and artists Taher Romdhan recommends.",
    },
  },

  /** The navigation bar and the foot of the page. */
  nav: {
    mainLabel: "Main",
    footerLabel: "Footer",
    homeLabel: "{name}, home",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    home: "Home",
    portfolio: "Portfolio",
    contact: "Contact",
    packs: "Packs",
    gallery: "Gallery",
    collaborations: "Bon Plan",
    feedbacks: "Feedbacks",
    reservation: "Reservation",
    clientArea: "Client area",
    collaborate: "Propose",
    /** The button that goes to the other language: it names that language, in that language. */
    switchLabel: "العربية",
    switchAria: "Read this page in Arabic",
    switchLang: "ar-TN",
  },

  hero: {
    name: "Taher Romdhan",
    logoAlt: "Taher Romdhan Photography",
    slogan: "Capturing your most beautiful moments",
    work: "View my work",
    scroll: "Scroll down",
    socialLabel: "Social media",
  },

  gallery: {
    eyebrow: "Curated gallery",
    title: "Selected Photographs",
    all: "All",
    tabsLabel: "Gallery categories",
    regionLabel: "Selected photographs",
    viewProject: "View project",
    empty: "New projects are on their way. Please check back soon.",
    openProject: forms({ one: "View project: {title}, {n} photograph", other: "View project: {title}, {n} photographs" }),
    tab: forms({ one: "{name}, {n} project", other: "{name}, {n} projects" }),
    /** The book that opens on a project. */
    book: {
      close: "Close project",
      previous: "Previous page",
      next: "Next page",
      runningHead: "{name} · Project {number}",
      fin: "Fin",
      closing: forms({ one: "{category} · {n} photograph", other: "{category} · {n} photographs" }),
      oneSpread: "Photograph {a} of {n}",
      twoSpread: "Photographs {a} and {b} of {n}",
    },
  },

  /** The words around the packages. The packs themselves come from the dashboard; `items` are samples shown only until their table exists. */
  packs: {
    eyebrow: "Our packs",
    title: "Choose your story",
    price: "Price on request",
    cta: "Reserve this pack",
    empty: "New packs are on their way.",
    items: [
      { name: "Essential", description: "For an intimate session.", features: ["2 hours of coverage", "One location", "40 retouched photos", "Private online gallery"] },
      { name: "Signature", description: "For the engagement or the big evening.", features: ["5 hours of coverage", "Two locations", "150 retouched photos", "Short highlight film", "Private online gallery"] },
      { name: "Royal", description: "For the whole wedding, from the first look.", features: ["Full day coverage", "Unlimited locations", "300 retouched photos", "Wedding film", "Printed album"] },
    ],
  },

  reservation: {
    slogan: ["Your story,", "framed forever."],
    cta: "Reserve your session",
  },

  booking: {
    dialogLabel: "Reserve a session",
    eyebrow: "Reserve a session",
    close: "Close reservation",
    progress: "Progress",
    steps: { date: "Date", details: "Details", poses: "Poses", done: "Done" },
    headings: {
      1: {
        title: "Choose your days",
        hint: "Click the days you want: one day, or several days that are apart. To book days in a row, switch to Interval and click the first day, then the last day. We will agree the exact time together.",
      },
      2: { title: "Your details", hint: "Where are you, and how can we reach you?" },
      3: {
        title: "Choose your poses",
        hint: "Swipe right on the poses you love, left on the ones you don't. This step is optional: we will plan the shoot together.",
      },
      4: { title: "Request received", hint: "Thank you. Here is what happens next." },
    },
    days: forms({ one: "1 day", other: "{n} days" }),
    poses: forms({ one: "1 pose", other: "{n} poses" }),

    // Step 1: the calendar and the days chosen.
    yourDays: "Your days",
    selectedDay: "Selected day",
    intervalTo: "to {date}",
    pickLast: " · now pick the last day, or continue with this day",
    startOver: "Start over",
    noTimeTitle: "No need to choose a time",
    noTimeText: "Just pick your days. We will call you to confirm them and agree the time.",
    pickFirstTitle: "Pick your first day",
    pickFirstText:
      "Click one day, or several days that are apart. To book days in a row, switch to Interval and click the first and the last day.",
    removeHint: "Click a chosen day again to remove it.",
    selectDays: "Select your days",

    // Step 2: the details.
    timeAgreed: "Time agreed with you afterwards",
    change: "Change",
    fullName: "Full name",
    fullNamePlaceholder: "Camille Laurent",
    phone: "Phone",
    phonePlaceholder: "22 345 678",
    address: "Address",
    addressPlaceholder: "Street, city",
    notes: "Anything we should know?",
    optional: "(optional)",
    notesPlaceholder: "Location, mood, number of people…",
    validation: {
      name: "Please enter your name.",
      phone: "Enter your 8-digit phone number.",
      address: "Please enter your address.",
    },

    // Step 4: the receipt.
    thankYouNamed: "Thank you, {name}.",
    thankYou: "Thank you.",
    received: "Your reservation request has been received.",
    receipt: {
      date: "Date",
      dates: "Dates",
      time: "Time",
      toBeAgreed: "To be agreed with you",
      weWillCall: "We will call",
      address: "Address",
      poses: "Poses",
      noPoses: "None chosen: we will plan them together",
      posesChosen: forms({ one: "1 pose chosen", other: "{n} poses chosen" }),
      posesLabel: "Your poses",
    },
    doneNote: "We will call you to confirm your session.",

    // The foot of the dialog.
    continue: "Continue",
    back: "Back",
    confirm: "Confirm reservation",
    sending: "Sending…",
    closeButton: "Close",
    noPoseLiked: "No pose liked yet (optional)",
    /** `{count}` is shown in bold: "2 poses liked". */
    posesLiked: "{count} liked",

    // Why a click on the calendar was refused, and what went wrong when sending.
    problems: {
      unavailable: "{date} is not available",
      day: "{why}.",
      tooMany: "A request can hold up to {max} days. Remove a day to add another.",
    },
    /** What went wrong when sending. The reservation API answers with a `code` (see app/api/reservation/route.ts) and these are its words. */
    errors: {
      taken: "Some of those days have just been taken. Please choose again.",
      /** `{dates}` are the days that went: "Sat 12 Dec · Sun 13 Dec". */
      takenOne: "{dates} has just been taken. Please choose another day.",
      takenMany: "These days have just been taken: {dates}. Please choose other days.",
      duplicate: "There is already a request from this phone number for {dates}. Please choose other days.",
      days: "Choose between 1 and {max} days.",
      invalidDate: "Invalid date or time.",
      unavailable: "One of those dates is not available.",
      poses: "One of the poses you chose is not available. Please choose again.",
      save: "We could not save your request. Please try again shortly.",
      generic: "Something went wrong. Please try again.",
      network: "We could not reach the server. Check your connection and try again.",
    },

    calendar: {
      weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      previousMonth: "Previous month",
      nextMonth: "Next month",
      /** What a screen reader hears for a day: "Saturday 12 December 2026, available". */
      dayLabel: "{date}, {state}",
      daySelectedLabel: "{date}, {state}, selected",
      dayAvailable: "available",
      dayUnavailable: "not available to book",
      /** The two ways a click is read: a day in or out, or the two ends of an interval. */
      mode: { label: "How to choose", days: "Days", interval: "Interval" },
    },

    swiper: {
      all: "All",
      groups: { couple: "Couple", bride: "Bride" },
      showPosesFor: "Show poses for",
      noMore: "No more poses",
      left: "{n} left",
      undo: "Undo",
      undoLast: "Undo the last swipe",
      skip: "Skip: {title}",
      like: "Like: {title}",
      deckRole: "deck of pose cards",
      deckLabel: "Poses. Press the right arrow key to like the pose on top, or the left arrow key to skip it.",
      stampLike: "Like",
      stampNope: "Nope",
      noPosesHere: "No poses here",
      everyPose: "That was every pose",
      everyPoseInGroup: "That was every pose in this group",
      noneLiked: "You have not liked any pose yet. That is fine: we will plan them together.",
      liked: "You liked {poses}. Tap one to take it back out.",
      likedLabel: "Poses you liked",
      remove: "Remove {title}",
      undoLastText: "Undo last swipe",
      startOver: "Start over",
      announceLiked: "Liked {title}.",
      announceSkipped: "Skipped {title}.",
      announceUndone: "Last swipe undone.",
      /** The titles of the poses, by id. English uses the titles in lib/poses.ts, so this stays empty. */
      titles: {} as Record<string, string>,
    },
  },

  feedbacks: {
    eyebrow: "Client feedbacks",
    titleLead: "Words from",
    titleMark: "recent collaborators and clients.",
    previous: "Previous feedback",
    next: "Next feedback",
    label: "Client feedback",
    slide: "{i} of {n}",
    stars: "5 out of 5 stars",
  },

  collab: {
    hero: {
      title: ["Bon", "plan."],
      /** What a screen reader hears for the title: "Collaborations: Made together." */
      titleLabel: "{title}",
      lead: "Good addresses we recommend: brands, designers, venues and artists. Know one? Tell us.",
      propose: "Propose a bon plan",
      browse: "See the bons plans",
      scroll: "Scroll",
    },
    marquee: "Bon plan",
    showcase: {
      emptyLead: "New work,",
      emptyAccent: "coming soon",
      titleLead: "Our bons plans",
      titleAccent: "picked for you",
      all: "All",
      filterLabel: "Filter the bons plans",
      showing: forms({ one: "Showing {n} bon plan", other: "Showing {n} bons plans" }),
      viewRow: "View bon plan: {title}, {partner}",
      view: "View bon plan",
    },
    dialog: {
      close: "Close bon plan",
      previous: "Previous photograph",
      next: "Next photograph",
      film: "Film ",
      photograph: "Photograph ",
      showPhoto: "Show photograph {i} of {n}",
      showFilm: "Show film {i} of {n}",
      prompt: "Interested in this bon plan?",
      cta: "Ask about this bon plan",
    },
    process: {
      eyebrow: "How it works",
      titleLead: "Call or email.",
      titleAccent: "That\u2019s it.",
      call: "Call",
      email: "Email",
    },
  },
};

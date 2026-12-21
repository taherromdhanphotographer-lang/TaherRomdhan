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
    /** What the collaborations list calls the photographer: "Taher × Maison Firdaws". */
    firstName: "Taher",
  },

  meta: {
    home: {
      title: "Taher Romdhan — Editorial & Portrait Photographer",
      description:
        "Fine-art portraiture, architectural studies, and brand campaigns photographed on medium-format film and digital in Paris and worldwide.",
    },
    collab: {
      title: "Collaborations — Taher Romdhan",
      description:
        "Brands, designers, venues and artists Taher Romdhan has made work with, and an open invitation to propose the next collaboration.",
    },
  },

  /** The navigation bar and the foot of the page. */
  nav: {
    mainLabel: "Main",
    footerLabel: "Footer",
    homeLabel: "{name}, home",
    openMenu: "Open menu",
    closeMenu: "Close menu",
    about: "About Me",
    gallery: "Gallery",
    collaborations: "Collaborations",
    feedbacks: "Feedbacks",
    reservation: "Reservation",
    clientArea: "Client area",
    collaborate: "Collaborate",
    /** The button that goes to the other language: it names that language, in that language. */
    switchLabel: "العربية",
    switchAria: "Read this page in Arabic",
    switchLang: "ar-TN",
  },

  hero: {
    name: "Taher Romdhan",
    slogan: "Photographer",
    socialLabel: "Social media",
  },

  about: {
    eyebrow: "ABOUT THE PHOTOGRAPHER",
    description: "Welcome to my world of photography, where every frame tells a story and every detail matters.",
    place: "Tunisia",
    light: "Natural light",
    disciplinesLabel: "Disciplines",
    disciplines: ["Editorial Portraits", "Brand Campaigns", "Architecture & Interiors", "Weddings"],
    statValue: "5+",
    statLabel: "Years of experience",
    portraitAlt: "Portrait of the photographer in a black t-shirt, standing in front of a gold-framed red arch",
    lensLabel: "Take a shot of the portrait",
    lensTip: "Take a shot",
    lensCaptured: "Captured ✓",
    lensStatus: "Photo captured",
  },

  gallery: {
    eyebrow: "CURATED GALLERY",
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
    noTimeText: "Just pick the day. We will get in touch to agree the exact time with you.",
    pickFirstTitle: "Pick your first day",
    pickFirstText:
      "Click one day, or several days that are apart. To book days in a row, switch to Interval and click the first and the last day. Each day takes two reservations: a day marked 1/2 can still be booked.",
    removeHint: "Click a chosen day again to remove it.",
    availabilityError: "We could not check which days are taken. You can still choose: we will tell you if a day has gone.",
    selectDays: "Select your days",

    // Step 2: the details.
    timeAgreed: "Time agreed with you afterwards",
    change: "Change",
    fullName: "Full name",
    fullNamePlaceholder: "Camille Laurent",
    phone: "Phone",
    phonePlaceholder: "+216 22 345 678",
    address: "Address",
    addressPlaceholder: "Street, city",
    notes: "Anything we should know?",
    optional: "(optional)",
    notesPlaceholder: "Location, mood, number of people…",
    validation: {
      name: "Please enter your name.",
      phone: "Enter a valid phone number.",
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
      full: "{date} is fully booked",
      closed: "{date} is closed",
      unavailable: "{date} is not available",
      day: "{why}.",
      tooMany: "A request can hold up to {max} days. Remove a day to add another.",
      tooFar: "A request can hold up to {max} days. The furthest this interval can go is {date}.",
      blocked: "{why}, so your interval cannot run through it. Pick a nearer day, or start over.",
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
      key: "Key",
      available: "Available",
      half: "1/{n} booked, still open",
      full: "Fully booked",
      /** What a screen reader hears for a day: "Saturday 12 December 2026, available". */
      dayLabel: "{date}, {state}",
      daySelectedLabel: "{date}, {state}, selected",
      dayAvailable: "available",
      dayHalf: "{held} of {n} places taken, still available",
      dayFull: "fully booked",
      dayClosed: "studio closed",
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
    eyebrow: "CLIENT FEEDBACKS",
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
      title: ["Made", "together."],
      /** What a screen reader hears for the title: "Collaborations: Made together." */
      titleLabel: "Collaborations: {title}",
      lead: "I make work with brands, designers, venues and artists. Have a project in mind? Let\u2019s talk.",
      propose: "Propose a collaboration",
      browse: "Browse the work",
      scroll: "Scroll",
    },
    marquee: "Collab",
    showcase: {
      emptyLead: "New work,",
      emptyAccent: "coming soon",
      titleLead: "Work we made",
      titleAccent: "together",
      all: "All",
      filterLabel: "Filter collaborations",
      showing: forms({ one: "Showing {n} collaboration", other: "Showing {n} collaborations" }),
      viewRow: "View collaboration: {title}, with {partner}",
      view: "View collaboration",
    },
    dialog: {
      close: "Close collaboration",
      previous: "Previous photograph",
      next: "Next photograph",
      film: "Film ",
      photograph: "Photograph ",
      with: "with",
      showPhoto: "Show photograph {i} of {n}",
      showFilm: "Show film {i} of {n}",
      prompt: "Have something like this in mind?",
      cta: "Collaborate with me",
    },
    process: {
      eyebrow: "HOW IT WORKS",
      titleLead: "Call or email.",
      titleAccent: "That\u2019s it.",
      call: "Call",
      email: "Email",
    },
  },
};

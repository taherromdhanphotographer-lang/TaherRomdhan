/**
 * The site's photographs, its sample content and its contact details live here.
 *
 * The words of the interface (headings, buttons, labels) do not: the home page and the collaborations page are
 * available in English and in Tunisian Arabic, and their copy is in lib/i18n (en.ts and ar.ts). What stays here is
 * what the studio replaces with its own: the testimonials (with their Arabic beside them), the first gallery
 * projects and the first collaborations.
 *
 * The Figma template ships without photographs, so image slots render as the empty panels
 * shown in the design until they get a `src`. Put files in /public and set
 * `src: "/your-file.jpg"` (or use the `photo()` helper below) to fill a slot.
 */

export type PhotoSlot = {
  /** Path under /public, e.g. "/portrait.jpg". Leave undefined for the empty panel. */
  src?: string;
  alt: string;
};

/* ---------------------------------------------------------------- Photos */

const shot = (file: string, alt: string): Required<PhotoSlot> => ({ src: `/${encodeURI(file)}`, alt });

/**
 * Every photo in /public, in one list. Use `photo(n)` (the index shown in the comment) anywhere
 * below. To add a photo, drop the file in /public and add a line here.
 */
const PHOTOS: Required<PhotoSlot>[] = [
  /* 0 */ shot("611283417_18355939429161932_8750172399504585868_n.jpeg", "Couple in turquoise and gold traditional dress holding hands and looking at each other"),
  /* 1 */ shot("612137278_18355939459161932_7366261274787250351_n.jpeg", "Couple in turquoise and gold traditional dress, her hand on his shoulder, he holding a cane"),
  /* 2 */ shot("igexport-DTF7TO3CJG2-10.jpg", "Smiling man in a pale blue cloak with a blue embroidered stole"),
  /* 3 */ shot("igexport-DTF7TO3CJG2-11.jpg", "Woman in a turquoise and gold gown holding a white bouquet"),
  /* 4 */ shot("igexport-DTF7TO3CJG2-13.jpg", "Couple standing hand in hand in front of a gilded archway"),
  /* 5 */ shot("igexport-DTF7TO3CJG2-3.jpg", "Man kissing a woman's hand as she holds a white bouquet"),
  /* 6 */ shot("igexport-DTF7TO3CJG2-4.jpg", "Couple in turquoise and gold dress in front of a gilded archway"),
  /* 7 */ shot("igexport-DTF7TO3CJG2-8.jpg", "Woman in a crown and turquoise gown holding a white bouquet"),
  /* 8 */ shot("igexport-DfP54XDiJ_0-10.jpg", "Couple in black and gold embracing on a red and gold set"),
  /* 9 */ shot("igexport-DfP54XDiJ_0-13.jpg", "Smiling man in a black robe with red embroidery, a woman in black behind him"),
  /* 10 */ shot("igexport-DgA0XKViIHl-2.jpg", "Woman in a champagne gown with a high slit walking along a garden path"),
  /* 11 */ shot("igexport-DgA0XKViIHl-4.jpg", "Woman in a beaded champagne gown facing a man in a grey suit in a garden"),
  /* 12 */ shot("igexport-DgA0XKViIHl-5.jpg", "Man in a grey suit kissing a woman's hand among garden trees"),
  /* 13 */ shot("igexport-DgA0XKViIHl-9.jpg", "Couple walking hand in hand along a garden path"),
  /* 14 */ shot("igexport-DgA0XKViIHl.jpg", "Couple holding hands in a garden, she in champagne, he in a grey cape"),
  /* 15 */ shot("igexport-DgVVMpJCB8G-2.jpg", "Couple embracing at night in flowing capes in a lamplit courtyard"),
  /* 16 */ shot("igexport-DgVVMpJCB8G-8.jpg", "Couple holding hands in front of stone arches"),
  /* 17 */ shot("igexport-DgVVMpJCB8G-9 (1).jpg", "Couple embracing beneath a stone arch at night"),
  /* 18 */ shot("igexport-DgVVMpJCB8G.jpg", "Woman in a beaded champagne gown in warm light, a man out of focus behind her"),
];

const photo = (n: number): Required<PhotoSlot> => PHOTOS[n];

/* ---------------------------------------------------------------- Videos */

export type VideoSlot = {
  /** Path under /public, e.g. "/videos/avenor-autumn.mp4". */
  src: string;
  /** Shown to the client, and as the video's accessible name. */
  title: string;
};

/**
 * Every video a client can be given, for the studio dashboard's video picker. To add one, put the
 * file in /public/videos (MP4 plays everywhere) and add a line here, for example:
 *   { src: "/videos/avenor-autumn.mp4", title: "Avenor Autumn, the film" },
 */
export const VIDEO_LIBRARY: readonly VideoSlot[] = [
  // Screen recordings to test the video features with (public/videos/Screen Recordings).
  { src: "/videos/Screen Recordings/Screen Recording 2026-12-04 122628.mp4", title: "Screen recording, 4 Dec 2026, 12:26" },
  { src: "/videos/Screen Recordings/Screen Recording 2026-12-04 131419.mp4", title: "Screen recording, 4 Dec 2026, 13:14" },
  { src: "/videos/Screen Recordings/Screen Recording 2026-12-09 184600.mp4", title: "Screen recording, 9 Dec 2026, 18:46" },
];

/** Every photograph in /public, for the studio dashboard's photo picker. */
export const PHOTO_LIBRARY: readonly Required<PhotoSlot>[] = PHOTOS;

/** The photographer's own portrait (public/taher.jpg), used in the About section only. */
const PHOTOGRAPHER: Required<PhotoSlot> = {
  src: "/taher.jpg",
  alt: "Portrait of the photographer in a black t-shirt, standing in front of a gold-framed red arch",
};

/** The studio's name, for the dashboards and the sign-in page (English only). The public pages take theirs, and their title and description, from the dictionaries in lib/i18n. */
export const SITE = {
  name: "Taher Romdhan",
  studio: "Taher Romdhan",
  /** Where the site lives: search engines and link previews need whole addresses. */
  url: "https://taherromdhan.com",
};

/**
 * How visitors reach the studio about a collaboration: directly, by phone or email. There is no form.
 * The email is still a placeholder: REPLACE it with the real address.
 */
export const CONTACT = {
  phone: "+216 24 088 898",
  /** The same number in the form a phone can dial: the country code and digits only. */
  phoneHref: "+21624088898",
  email: "hello@example.com",
};

/**
 * The links of the navigation bar and of the foot of the page. Absolute paths (`/#about`, not `#about`), so the
 * same links work from every page of the site. `key` is the link's name in the dictionaries (lib/i18n), which
 * hold the words; in another language the path gets that language's prefix (see `localePath`).
 */
export const NAV_LINKS = [
  { key: "about", href: "/#about" },
  { key: "gallery", href: "/#gallery" },
  { key: "collaborations", href: "/collaborations" },
  { key: "feedbacks", href: "/#feedbacks" },
] as const;

export const FOOTER_LINKS = [
  { key: "about", href: "/#about" },
  { key: "gallery", href: "/#gallery" },
  { key: "collaborations", href: "/collaborations" },
  { key: "reservation", href: "/#reservation" },
  { key: "feedbacks", href: "/#feedbacks" },
] as const;

/** The client area (the login page) is a button in the navbar, not a link. It is in English only. */
export const CLIENT_AREA_HREF = "/login";

/* ------------------------------------------------------------------ Hero */

export type SocialName = "instagram" | "facebook" | "youtube" | "x";

/**
 * Small icon links in the hero, next to the phone number: Facebook and Instagram only, each pointing at the
 * studio's own profile.
 */
export const SOCIAL_LINKS: { name: SocialName; label: string; href: string }[] = [
  { name: "facebook", label: "Facebook", href: "https://www.facebook.com/profile.php?id=61574995272918" },
  { name: "instagram", label: "Instagram", href: "https://www.instagram.com/taher.romdhan/" },
];

/**
 * Animated photo wall behind the hero: three columns that drift endlessly, the outer two
 * moving up and the middle one moving down.
 *
 * Each tile is a photo slot. Until you set `src` (a path under /public), a tile renders as
 * a soft, palette-toned panel so the motion is visible. `tone` (0-3) picks the panel colour
 * and `ratio` sets the tile's aspect ratio (photos are cropped to fit, so portrait ratios
 * suit portrait shots). Give each column enough tiles to be taller than the hero (4+ tiles)
 * — the list is repeated automatically for a seamless loop, and the drift speed adapts to
 * the column length.
 */
export type WallTile = {
  src?: string;
  ratio: "2 / 3" | "4 / 5" | "3 / 4" | "1 / 1" | "3 / 2";
  tone: 0 | 1 | 2 | 3;
};

/** Photo indexes per column (outer columns drift up, the middle one down). Colour sets are
 *  interleaved so neighbouring tiles rarely match. */
const WALL_COLUMNS: number[][] = [
  [0, 10, 8, 16, 3, 13, 18],
  [12, 2, 15, 5, 9, 14],
  [4, 11, 7, 17, 6, 1],
];

const WALL_RATIOS = ["3 / 4", "4 / 5", "2 / 3"] as const;

export const HERO_WALL: WallTile[][] = WALL_COLUMNS.map((column, c) =>
  column.map((n, r) => ({
    src: photo(n).src,
    ratio: WALL_RATIOS[(r + c) % WALL_RATIOS.length],
    tone: ((r + c) % 4) as WallTile["tone"],
  })),
);

/** How many times the name is repeated in the band under the hero (the four slots of the pill). */
export const TICKER_REPEAT = 4;

/* ----------------------------------------------------------------- About */

/** The About section's portrait. Its words (the sentence, the badges, the disciplines, the figure) are in lib/i18n. */
export const ABOUT = {
  /** Shown in the About section's 3D scene (see components/About.tsx). Its description is `about.portraitAlt` in lib/i18n. */
  portrait: PHOTOGRAPHER,
};

/* --------------------------------------------------------------- Gallery */

/**
 * The gallery STARTS with these categories and projects. From the studio's first change in the
 * dashboard (Gallery) on, the dashboard owns them: categories, the projects in each, and the photographs
 * in each project (see lib/gallery.ts). The "All" tab is added by the gallery itself.
 */
export const GALLERY_CATEGORIES = ["Portraits", "Architecture", "Editorial"] as const;

/**
 * One gallery project, as the carousel shows it. `src` / `alt` are its cover (the card in the
 * carousel); `images` is the full set shown in the project dialog, cover first. `category` is the
 * name of its category, which the studio chooses.
 */
export type GalleryItem = Required<PhotoSlot> & {
  number: string;
  title: string;
  category: string;
  images: Required<PhotoSlot>[];
};

/** Builds a project from photo-list indices. The first index is the cover. */
const project = (
  number: string,
  title: string,
  category: (typeof GALLERY_CATEGORIES)[number],
  ...photos: number[]
): GalleryItem => ({ number, title, category, ...photo(photos[0]), images: photos.map(photo) });

// Titles and categories are the template's. Photos are grouped by shoot (see the PHOTOS list):
// turquoise & gold = 0-7, black & gold = 8-9, garden = 10-14, night arches = 15-18. Some
// shoots are small, so a few photographs appear in more than one project until real sets exist.
export const GALLERY_ITEMS: GalleryItem[] = [
  project("01", "Lumière du Matin", "Portraits", 3, 7, 2, 4),
  project("02", "Stonehaven Pavilion", "Architecture", 17, 15, 12, 14),
  project("03", "Avenor Autumn", "Editorial", 8, 9, 15),
  project("04", "Monolith Silhouettes", "Portraits", 18, 10, 11, 13),
  project("05", "Form & Vessel", "Editorial", 5, 0, 1, 6),
  project("06", "Galerie Brut", "Architecture", 16, 18, 13, 10),
  project("07", "Atelier Monograph", "Editorial", 9, 8, 18),
  project("08", "Studio Daylight", "Editorial", 13, 14, 12, 16),
];

/* ----------------------------------------------------------- Reservation */

export const SESSION_TYPES = [
  { value: "portrait", label: "Portrait Sitting" },
  { value: "editorial", label: "Editorial & Brand Campaign" },
  { value: "architectural", label: "Architectural & Interior Study" },
] as const;

export type SessionValue = (typeof SESSION_TYPES)[number]["value"];

/* ------------------------------------------------------------- Feedbacks */

/** One testimonial. `ar` is the same card in Tunisian Arabic: the quote and the role (names stay as they are). */
export type Testimonial = {
  quote: string;
  name: string;
  role: string;
  ar?: { quote: string; role: string };
};

/**
 * Each testimonial is one card in the Feedbacks slider; add as many as you like. Quotes have no
 * quotation marks of their own: the card draws a decorative one. The Arabic page shows `ar` (and
 * falls back to the English text for a card that has none).
 *
 * PLACEHOLDERS: every name, role and quote below is sample text so the slider can be seen with a full
 * set of cards. Replace them with real client feedback (and real names) before the site goes live.
 */
export const TESTIMONIALS: Testimonial[] = [
  {
    quote:
      "Taher has an extraordinary eye for quiet natural light. Our autumn campaign felt effortless on set, and every frame carried genuine warmth.",
    name: "Claire Beaumont",
    role: "Creative Lead, Avenor",
    ar: {
      quote: "طاهر عندو عين استثنائية للضوء الطبيعي الهادي. حملة الخريف متاعنا مشات بسلاسة في البلاتو، وكل صورة فيها دفا حقيقي.",
      role: "مسؤولة الإبداع، Avenor",
    },
  },
  {
    quote:
      "I was nervous about being photographed all day. Taher kept everything so relaxed that the pictures feel like memories, not poses.",
    name: "Ines Ben Salah",
    role: "Bride, Hammamet",
    ar: {
      quote: "كنت متوترة باش نتصوّر النهار الكل. طاهر خلّى كل شيء مريح لدرجة إنّو الصور تحسّها ذكريات، موش وضعيات.",
      role: "عروسة، الحمامات",
    },
  },
  {
    quote:
      "He photographed our limestone pavilion across two days of shifting sun. The architectural restraint and tonal depth exceeded every expectation.",
    name: "Julian Vance",
    role: "Partner, Stonehaven",
    ar: {
      quote: "صوّر الجناح متاعنا من الحجر الجيري على مدى نهارين والشمس تتبدّل. بساطة التصميم وعمق الألوان فاتو كل توقّعاتنا.",
      role: "شريك، Stonehaven",
    },
  },
  {
    quote:
      "He found the quiet moments between the big ones: my mother's hands, my father's laugh. Those are the pictures we framed first.",
    name: "Karim & Salma Trabelsi",
    role: "Wedding clients",
    ar: {
      quote: "لقى اللحظات الهادية بين اللحظات الكبار: إيدين ماما، وضحكة بابا. هاذم الصور اللي حطّيناهم في الإطار قبل الكل.",
      role: "حرفاء العرس",
    },
  },
  {
    quote:
      "Calm direction from start to finish. I rarely feel comfortable in front of a lens, yet the medium-format portraits became my favorite work.",
    name: "Maxime Perrolle",
    role: "Industrial Designer",
    ar: {
      quote: "توجيه هادي من الأول للآخر. نادرا ما نرتاح قدّام الكاميرا، ومع هذا بورتريهات الميديوم فورمات ولاو أحسن صور عندي.",
      role: "مصمّم صناعي",
    },
  },
  {
    quote:
      "Precise, patient and wonderfully easy to work with. The editorial series arrived early, and the whole team loved its tone.",
    name: "Élodie Marchand",
    role: "Art Director, Maison Lune",
    ar: {
      quote: "دقيق، صبور وساهل برشا في الخدمة معاه. السلسلة وصلت بكري، والفريق الكل عجبو الطابع متاعها.",
      role: "مديرة فنية، Maison Lune",
    },
  },
  {
    quote:
      "Taher understands scale and shadow. Our interiors look lived in without losing a single line of the original design.",
    name: "Thomas Rey",
    role: "Architect, Atelier Rey",
    ar: {
      quote: "طاهر يفهم في المقاييس والظل. الديكورات متاعنا تبان عايشة من غير ما تضيع حتى خط من التصميم الأصلي.",
      role: "مهندس معماري، Atelier Rey",
    },
  },
  {
    quote:
      "Every frame felt considered. We booked a second session before the first gallery had even been delivered.",
    name: "Amel Jaziri",
    role: "Creative Director",
    ar: {
      quote: "كل صورة تحسّها مدروسة. حجزنا جلسة ثانية قبل ما توصلنا حتى المعرض الأول.",
      role: "مديرة إبداعية",
    },
  },
];

/* -------------------------------------------------------- Collaborations */

/**
 * The categories a new site starts with. The studio manages its own from the dashboard (add, rename, delete), and they
 * are kept with the rest of its data: see `storedCollabCategories` in lib/collaborations.ts. "All" is the filter that
 * shows everything; it is not a category a collaboration can have.
 */
export const COLLAB_CATEGORIES = ["All", "Fashion", "Venues", "Brands", "Artists"] as const;

/** The name of a category, as the studio wrote it. */
export type CollabCategory = string;

/**
 * A film shown in a collaboration's viewer, after its photographs. A file the studio uploaded (see lib/uploads.ts).
 * `poster` is its cover, filled in from the upload when the public pages are built (lib/collaborations.ts), not stored here.
 */
export type CollabVideo = { src: string; title: string; poster?: string };

/**
 * One collaboration. `src` / `alt` are its cover (the card on the collaborations page); `images`
 * is the full set shown in its dialog, cover first. `number` is assigned from the order below.
 */
export type Collaboration = Required<PhotoSlot> & {
  /** Short, unique, URL-safe id. */
  slug: string;
  number: string;
  /** The brand, venue or artist the work was made with. */
  partner: string;
  title: string;
  category: CollabCategory;
  year: string;
  location: string;
  /** What the photographer did on the project. */
  role: string;
  /** One line, shown on the card. */
  summary: string;
  /** The story, one paragraph per entry. */
  story: string[];
  deliverables: string[];
  credits: { role: string; name: string }[];
  quote?: { text: string; by: string };
  images: Required<PhotoSlot>[];
  /** Films, shown after the photographs. Missing when there are none. */
  videos?: CollabVideo[];
};

type CollabDraft = Omit<Collaboration, "number" | "src" | "alt" | "images">;

/** Builds a collaboration from photo-list indices (see PHOTOS). The first index is the cover. */
const collab = (draft: CollabDraft, ...photos: number[]): Omit<Collaboration, "number"> => ({
  ...draft,
  ...photo(photos[0]),
  images: photos.map(photo),
});

/**
 * HOW TO ADD A COLLABORATION: drop the photographs in /public, add them to PHOTOS above, then add a
 * `collab({...}, coverIndex, ...moreIndices)` entry here. It appears on the Collaborations page
 * (and in its filters, dialog and hero) automatically. The newest work goes first.
 *
 * PLACEHOLDERS: every partner, quote and credit below is invented sample text, written around the
 * photographs that are already in /public. Replace them with real collaborations before launch.
 */
export const COLLABORATIONS: Collaboration[] = [
  collab(
    {
      slug: "turquoise-collection",
      partner: "Maison Firdaws",
      title: "The Turquoise Collection",
      category: "Fashion",
      year: "2026",
      location: "Tunis",
      role: "Lead photographer",
      summary: "A ceremonial couture line in turquoise and gold, from the first fitting to the final frame.",
      story: [
        "Maison Firdaws arrived with one colour and a great deal of history. We built the whole campaign around it: gilded arches for the set, slow natural light, and portraits that let the embroidery do the talking.",
        "Two days, three couples, forty hand-finished looks. Every frame was made to be printed large, so the lookbook, the boutique windows and the invitation suite all came from the same set.",
      ],
      deliverables: ["48 retouched images", "Printed lookbook", "Boutique window prints"],
      credits: [
        { role: "Creative direction", name: "Maison Firdaws" },
        { role: "Photography", name: "Taher Romdhan" },
        { role: "Styling & make-up", name: "Studio Kohl" },
      ],
      quote: { text: "He understood the gold before we had even explained it.", by: "Leïla Firdaws, Founder" },
    },
    3, 7, 0, 1, 2, 4,
  ),
  collab(
    {
      slug: "jardin-de-soie",
      partner: "Atelier Soraya",
      title: "Jardin de Soie",
      category: "Fashion",
      year: "2026",
      location: "Lisbon",
      role: "Photographer",
      summary: "Champagne beadwork, a walled garden and the last hour of daylight.",
      story: [
        "Atelier Soraya wanted evening gowns that looked like they belonged outdoors. We found a quiet garden, waited for the sun to drop behind the trees, and shot until the light ran out.",
        "The beading catches everything, so we kept the frame calm: one gown, one gesture, one line of path leading away.",
      ],
      deliverables: ["32 retouched images", "Look-by-look contact sheets"],
      credits: [
        { role: "Design", name: "Atelier Soraya" },
        { role: "Photography", name: "Taher Romdhan" },
        { role: "Florals", name: "Verde Studio" },
      ],
      quote: { text: "The gowns looked alive. That is the highest thing I can say about a photograph.", by: "Soraya Medeiros, Designer" },
    },
    14, 10, 11, 13, 12,
  ),
  collab(
    {
      slug: "nuit-des-arcades",
      partner: "Palais Al Qamar",
      title: "Nuit des Arcades",
      category: "Venues",
      year: "2025",
      location: "Tunis",
      role: "Photographer",
      summary: "A heritage palace after dark: lamplit courtyards, stone arches and slow portraits.",
      story: [
        "Palais Al Qamar is at its best when the visitors have gone home. We spent one night in its courtyards with a lamp, two capes and a lot of patience, making the pictures the palace had never had.",
        "The set now opens the venue's website, its wedding brochure and its season announcement.",
      ],
      deliverables: ["24 retouched images", "Website hero set", "Brochure spreads"],
      credits: [
        { role: "Venue", name: "Palais Al Qamar" },
        { role: "Photography", name: "Taher Romdhan" },
      ],
    },
    15, 17, 16, 18,
  ),
  collab(
    {
      slug: "gilded-archway",
      partner: "Dar Zahra",
      title: "The Gilded Archway",
      category: "Venues",
      year: "2025",
      location: "Hammamet",
      role: "Photographer",
      summary: "A guesthouse with one extraordinary doorway, photographed through a whole wedding season.",
      story: [
        "Dar Zahra has one doorway every guest wants a picture in front of. We photographed it for a season, with real couples, in every kind of light, until it had a portrait style of its own.",
      ],
      deliverables: ["40 retouched images", "Seasonal portfolio"],
      credits: [
        { role: "Venue", name: "Dar Zahra" },
        { role: "Photography", name: "Taher Romdhan" },
      ],
    },
    4, 6, 5,
  ),
  collab(
    {
      slug: "noir-et-or",
      partner: "Aurelle Homme",
      title: "Noir & Or",
      category: "Brands",
      year: "2025",
      location: "Paris",
      role: "Campaign photographer",
      summary: "A black-and-gold evening capsule, lit like a stage.",
      story: [
        "Aurelle Homme's evening capsule is all black cloth and red-gold embroidery. We lit it like theatre: one warm key, deep shadows, and models who were allowed to laugh.",
        "The campaign ran across print, retail screens and social, from a single day on set.",
      ],
      deliverables: ["16 retouched images", "Retail screen loops", "Social crops"],
      credits: [
        { role: "Brand", name: "Aurelle Homme" },
        { role: "Photography", name: "Taher Romdhan" },
      ],
      quote: { text: "One day on set, and a campaign we are still using a year later.", by: "Marc Aurelle, Creative Director" },
    },
    8, 9,
  ),
  collab(
    {
      slug: "crown-and-kohl",
      partner: "Studio Kohl",
      title: "Crown & Kohl",
      category: "Artists",
      year: "2024",
      location: "Tunis",
      role: "Photographer & co-creator",
      summary: "A make-up and styling duo, a bouquet and one crown: a portrait series made with artists, not for them.",
      story: [
        "Studio Kohl and I started with a shared moodboard and no client. The series is what happened when two artists were given a free day, a crown and a bouquet.",
      ],
      deliverables: ["12 retouched images", "Co-published portfolio"],
      credits: [
        { role: "Make-up & styling", name: "Studio Kohl" },
        { role: "Photography", name: "Taher Romdhan" },
      ],
    },
    7, 3, 2,
  ),
].map((entry, index) => ({ ...entry, number: String(index + 1).padStart(2, "0") }));

export const COLLAB_TYPES = [
  { value: "campaign", label: "Brand campaign" },
  { value: "editorial", label: "Fashion editorial" },
  { value: "venue", label: "Venue or hospitality" },
  { value: "artist", label: "Artist project" },
  { value: "other", label: "Something else" },
] as const;

export type CollabType = (typeof COLLAB_TYPES)[number]["value"];

export const COLLAB_TIMEFRAMES = [
  { value: "soon", label: "Within 3 months" },
  { value: "year", label: "Later this year" },
  { value: "flexible", label: "Flexible" },
] as const;

export type CollabTimeframe = (typeof COLLAB_TIMEFRAMES)[number]["value"];

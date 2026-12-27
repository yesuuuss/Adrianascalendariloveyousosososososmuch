import {
  Bell,
  CalendarDays,
  CalendarHeart,
  CheckSquare,
  Droplet,
  Heart,
  House,
  Plane,
  Search,
  Settings,
  StickyNote,
  type LucideIcon,
} from "lucide-react";

export type Section = {
  slug: string;
  label: string;
  icon: LucideIcon;
  description: string;
  /** Phase of docs/ROADMAP.md that will build it. Absent once it is built. */
  phase?: number;
};

export const HOME: Section = {
  slug: "",
  label: "Home",
  icon: House,
  description: "",
};

export const SECTIONS: Section[] = [
  { slug: "calendar", label: "Calendar", icon: CalendarDays, description: "Your plans by month, week, day or as a list." },
  { slug: "tasks", label: "To-dos", icon: CheckSquare, phase: 4, description: "Cosas que hacer: yours, mine and ours." },
  { slug: "reminders", label: "Reminders", icon: Bell, phase: 4, description: "So nobody forgets the leche." },
  { slug: "notes", label: "Notes", icon: StickyNote, phase: 5, description: "Notes, your diary and the sticky board." },
  { slug: "us", label: "Us", icon: Heart, phase: 5, description: "Notes para ti, and the ones you leave back." },
  { slug: "dates", label: "Important dates", icon: CalendarHeart, phase: 6, description: "Birthdays, nuestro aniversario, and how long until each one." },
  { slug: "trips", label: "Travel", icon: Plane, phase: 6, description: "Where to next: bookings, plans and budget." },
  { slug: "cycle", label: "Cycle", icon: Droplet, phase: 7, description: "Private period tracking, with estimates." },
  { slug: "search", label: "Search", icon: Search, phase: 8, description: "One place to find anything." },
  { slug: "settings", label: "Settings", icon: Settings, description: "Your profile, the two of you, and your private space." },
];

export const hrefFor = (section: Section) => `/${section.slug}`;

const bySlug = (slug: string) => SECTIONS.find((section) => section.slug === slug)!;

/** The five thumb-reachable places on a phone. The rest is in the menu. */
export const MOBILE_SECTIONS = [HOME, ...["calendar", "tasks", "notes", "us"].map(bySlug)];
export const MORE_SECTIONS = SECTIONS.filter((section) => !MOBILE_SECTIONS.includes(section));

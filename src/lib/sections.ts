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
  /** Phase of docs/ROADMAP.md that builds the section. */
  phase: number;
};

export const HOME: Section = {
  slug: "",
  label: "Inicio",
  icon: House,
  description: "",
  phase: 1,
};

export const SECTIONS: Section[] = [
  { slug: "calendar", label: "Calendario", icon: CalendarDays, phase: 3, description: "Sus eventos por mes, semana, día o en lista." },
  { slug: "tasks", label: "Tareas", icon: CheckSquare, phase: 4, description: "Lo pendiente de cada quien y lo de los dos." },
  { slug: "reminders", label: "Recordatorios", icon: Bell, phase: 4, description: "Avisos con fecha, hora y repetición." },
  { slug: "notes", label: "Notas", icon: StickyNote, phase: 5, description: "Notas, diario y el tablero de sticky notes." },
  { slug: "us", label: "Nosotros", icon: Heart, phase: 5, description: "Las notas que se dejan el uno al otro." },
  { slug: "dates", label: "Fechas importantes", icon: CalendarHeart, phase: 6, description: "Cumpleaños, aniversarios y cuánto falta para cada uno." },
  { slug: "trips", label: "Viajes", icon: Plane, phase: 6, description: "Destinos, reservaciones, actividades y presupuesto." },
  { slug: "cycle", label: "Ciclo", icon: Droplet, phase: 7, description: "Seguimiento menstrual privado, con estimaciones." },
  { slug: "search", label: "Buscar", icon: Search, phase: 8, description: "Un solo lugar para encontrar cualquier cosa." },
  { slug: "settings", label: "Ajustes", icon: Settings, phase: 2, description: "Perfil, pareja, tema y notificaciones." },
];

export const hrefFor = (section: Section) => `/${section.slug}`;

const bySlug = (slug: string) => SECTIONS.find((section) => section.slug === slug)!;

/** The five thumb-reachable places on a phone. Everything else is in "Más". */
export const MOBILE_SECTIONS = [HOME, ...["calendar", "tasks", "notes", "us"].map(bySlug)];
export const MORE_SECTIONS = SECTIONS.filter((section) => !MOBILE_SECTIONS.includes(section));

import { addDays, set, subHours } from "date-fns";
import type { PlannerData } from "@/features/account/planner-data";
import type { DayOverview } from "@/features/home/day-overview";

/**
 * Invented content used to preview the design when no Supabase project is configured.
 * This repository is public: never put real names, dates or messages here.
 */
export const demoPlannerData: PlannerData = {
  isPreview: true,
  email: "ana@example.com",
  me: { id: "ana", name: "Ana" },
  partner: { id: "leo", name: "Leo" },
  nicknamesForMe: [],
  nicknamesForPartner: [],
  theme: "system",
  calendars: [
    { id: "us", preset: "us", emoji: "❤️", name: "Nosotros", color: "#d4537a", shared: true },
    { id: "work", preset: "work", emoji: "💼", name: "Trabajo", color: "#4a7bc8", shared: false },
    { id: "university", preset: "university", emoji: "🎓", name: "Universidad", color: "#8b63c4", shared: false },
    { id: "personal", preset: "personal", emoji: "🧘", name: "Personal", color: "#4f9a6b", shared: false },
    { id: "dates", preset: "dates", emoji: "🎂", name: "Fechas importantes", color: "#d9a521", shared: true },
    { id: "trips", preset: "trips", emoji: "✈️", name: "Viajes", color: "#4ba9cc", shared: true },
    { id: "cycle", preset: "cycle", emoji: "🩷", name: "Menstrual", color: "#e78fb0", shared: false },
  ],
  hiddenCalendarIds: [],
};

export function demoDay(now: Date): DayOverview {
  const at = (hours: number, minutes = 0, days = 0) =>
    set(addDays(now, days), { hours, minutes, seconds: 0, milliseconds: 0 });

  return {
    events: [
      { id: "e1", calendarId: "work", title: "Reunión de equipo", startsAt: at(9), endsAt: at(10), location: "" },
      { id: "e2", calendarId: "university", title: "Entrega de proyecto", startsAt: at(14), endsAt: at(15), location: "En línea" },
      { id: "e3", calendarId: "us", title: "Cena juntos", startsAt: at(19, 30), endsAt: at(21, 30), location: "Restaurante italiano" },
    ],
    message: { body: "Te amo muchísimo. Espero que tengas un bonito día.", author: "Leo", sentAt: subHours(now, 2) },
    stickies: [
      { id: "s1", body: "Te amo ❤️", color: "blush" },
      { id: "s2", body: "No olvides nuestro date 😘", color: "sky" },
      { id: "s3", body: "Compra leche", color: "butter" },
    ],
    task: { title: "Reservar restaurante", when: at(12, 0, 1), shared: true },
    reminder: { title: "Comprar regalo", when: at(18, 0, 2), shared: false },
    importantDate: { title: "Cumpleaños de Leo", when: at(0, 0, 12), shared: true },
  };
}

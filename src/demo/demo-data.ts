import { addDays, set, subHours } from "date-fns";

/**
 * Invented content used to preview the design until accounts exist (phase 2).
 * This repository is public: never put real names, dates or messages here.
 */
export type DemoCalendar = { id: string; emoji: string; name: string; color: string; shared: boolean };

export const DEMO_PERSON = "Ana";
export const DEMO_PARTNER = "Leo";

export const demoCalendars: DemoCalendar[] = [
  { id: "us", emoji: "❤️", name: "Nosotros", color: "#d4537a", shared: true },
  { id: "work", emoji: "💼", name: "Trabajo", color: "#4a7bc8", shared: false },
  { id: "university", emoji: "🎓", name: "Universidad", color: "#8b63c4", shared: false },
  { id: "personal", emoji: "🧘", name: "Personal", color: "#4f9a6b", shared: false },
  { id: "dates", emoji: "🎂", name: "Fechas importantes", color: "#d9a521", shared: true },
  { id: "trips", emoji: "✈️", name: "Viajes", color: "#4ba9cc", shared: true },
  { id: "cycle", emoji: "🩷", name: "Menstrual", color: "#e78fb0", shared: false },
];

export function demoDay(now: Date) {
  const at = (hours: number, minutes = 0, days = 0) =>
    set(addDays(now, days), { hours, minutes, seconds: 0, milliseconds: 0 });

  return {
    events: [
      { id: "e1", calendarId: "work", title: "Reunión de equipo", startsAt: at(9), endsAt: at(10), location: "" },
      { id: "e2", calendarId: "university", title: "Entrega de proyecto", startsAt: at(14), endsAt: at(15), location: "En línea" },
      { id: "e3", calendarId: "us", title: "Cena juntos", startsAt: at(19, 30), endsAt: at(21, 30), location: "Restaurante italiano" },
    ],
    message: { body: "Te amo muchísimo. Espero que tengas un bonito día.", author: DEMO_PARTNER, sentAt: subHours(now, 2) },
    stickies: [
      { id: "s1", body: "Te amo ❤️", color: "blush" },
      { id: "s2", body: "No olvides nuestro date 😘", color: "sky" },
      { id: "s3", body: "Compra leche", color: "butter" },
    ] as const,
    task: { title: "Reservar restaurante", when: at(12, 0, 1), shared: true },
    reminder: { title: "Comprar regalo", when: at(18, 0, 2), shared: false },
    importantDate: { title: "Cumpleaños de Leo", when: at(0, 0, 12), shared: true },
  };
}

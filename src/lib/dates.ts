import { differenceInCalendarDays, format } from "date-fns";
import { es } from "date-fns/locale";

export function greetingFor(date: Date) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return "Buenos días";
  if (hour >= 12 && hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

/** "Sábado 26 de diciembre" */
export function longDate(date: Date) {
  const text = format(date, "EEEE d 'de' MMMM", { locale: es });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "7:30 p. m." */
export function clockTime(date: Date) {
  const hour = date.getHours() % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hour}:${minutes} ${date.getHours() < 12 ? "a. m." : "p. m."}`;
}

/** "Hoy", "Mañana", "En 12 días", "Hace 3 días" */
export function relativeDay(date: Date, now: Date) {
  const days = differenceInCalendarDays(date, now);
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  if (days === -1) return "Ayer";
  return days > 0 ? `En ${days} días` : `Hace ${-days} días`;
}

/**
 * Creates two joined accounts with example plans in the LOCAL database.
 *
 *   npm run seed                 Ana and Leo
 *   npm run seed -- Eva Tom      any other two names
 *
 * It signs up and writes like the app does, so every permission applies.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_LOCAL_URL ?? "http://127.0.0.1:54321";
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("Demo data is only for a local database.");

const PASSWORD = "demo password";
const names = process.argv.slice(2, 4);
const [first = "Ana", second = "Leo"] = names;

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function createPerson(name) {
  const client = createClient(url, "sb_publishable_local-development-key", { auth: { persistSession: false } });
  const email = `${name.toLowerCase()}@example.com`;
  const { user } = check(await client.auth.signUp({ email, password: PASSWORD }));
  check(await client.from("profiles").insert({ id: user.id, display_name: name }).select("id"));
  return { client, id: user.id, name, email };
}

const a = await createPerson(first);
const b = await createPerson(second);
check(await b.client.rpc("accept_couple_invite", { code: check(await a.client.rpc("create_couple_invite")) }));
check(await a.client.from("profiles").update({ partner_nicknames: ["sunshine", "guapo"] }).eq("id", a.id).select("id"));
check(await b.client.from("profiles").update({ partner_nicknames: ["preciosa", "beautiful"] }).eq("id", b.id).select("id"));

/** A local time some days from now. */
function at(days, hours, minutes = 0) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours, minutes, 0, 0);
  return date;
}
/** The same day as the UTC midnight that all-day plans use. */
const day = (days) => {
  const date = at(days, 12);
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
};

async function plan(person, preset, title, start, end, { people = [], remind = null, ...more } = {}) {
  const calendars = check(await person.client.from("calendars").select("id, preset"));
  check(
    await person.client.rpc("save_event", {
      p_event: {
        id: null,
        calendar_id: calendars.find((calendar) => calendar.preset === preset).id,
        title,
        description: "",
        notes: "",
        location: "",
        starts_at: start.toISOString(),
        ends_at: end.toISOString(),
        is_all_day: false,
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        recurrence_rule: null,
        visibility: "calendar",
        ...more,
      },
      p_user_ids: people,
      p_guests: [],
      p_minutes_before: remind,
    }),
  );
}

const both = [a.id, b.id];
await plan(a, "work", "Team meeting", at(0, 9), at(0, 10), { recurrence_rule: "FREQ=WEEKLY;INTERVAL=1" });
await plan(a, "university", "Entrega de proyecto", at(0, 14), at(0, 15), { location: "Online" });
await plan(b, "us", "Dinner juntos", at(0, 19, 30), at(0, 21, 30), { location: "That Italian place", notes: "Table by the window, porfa.", people: both });
await plan(a, "us", `${b.name}'s gift 👀`, at(1, 17), at(1, 18), { visibility: "private", remind: 60 });
await plan(b, "us", "Movie night", at(3, 20), at(3, 22, 30), { recurrence_rule: "FREQ=WEEKLY;INTERVAL=1", people: both });
await plan(b, "work", "Client call", at(2, 11), at(2, 12));
await plan(a, "us", "Café con mamá", at(2, 11, 30), at(2, 13));
await plan(a, "trips", "Weekend by the lake", day(6), day(9), { is_all_day: true, location: "Atitlán", people: both });
await plan(a, "dates", `${b.name}'s birthday`, day(12), day(13), { is_all_day: true, recurrence_rule: "FREQ=YEARLY;INTERVAL=1" });

async function task(person, title, { shared = false, remindAt = null, ...more } = {}) {
  const values = { id: null, title, notes: "", priority: "normal", category: "", due_on: null, assigned_to: null, event_id: null, ...more };
  return check(await person.client.rpc("save_task", { p_task: values, p_shared: shared, p_remind_at: remindAt?.toISOString() ?? null }));
}
const dueIn = (days) => day(days).toISOString().slice(0, 10);
const dinner = check(await a.client.from("events").select("id").eq("title", "Dinner juntos").single()).id;
await task(b, "Book the restaurant", { shared: true, due_on: dueIn(0), priority: "high", assigned_to: a.id, event_id: dinner });
await task(a, "Comprar entradas", { shared: true, due_on: dueIn(3), assigned_to: b.id });
await task(a, "Súper: leche, pan, café", { shared: true });
await task(a, "Return library books", { due_on: dueIn(-2) });
await task(a, "Wrap the gift", { due_on: dueIn(1), remindAt: at(1, 16) });
await task(b, "Call the bank", { due_on: dueIn(0) });
const couple = check(await a.client.from("couple_members").select("couple_id").eq("user_id", a.id).single()).couple_id;
check(
  await a.client.from("reminders").insert({ owner_id: a.id, couple_id: couple, title: "Water the plantas", remind_at: at(1, 9).toISOString(), recurrence_rule: "FREQ=WEEKLY;INTERVAL=1" }).select("id"),
);

console.log(`Ready. Sign in with ${a.email} or ${b.email}, password "${PASSWORD}".`);

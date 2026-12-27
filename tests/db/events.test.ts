import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];
let ours: string;
let anas: string;

beforeAll(async () => {
  ({ db, as } = await createDatabase());
});

beforeEach(async () => {
  await db.exec("truncate calendars cascade");
  const add = async (coupleId: string | null) =>
    (await as<{ id: string }>(ANA, "insert into calendars (name, color, couple_id) values ('C', '#4a7bc8', $1) returning id", [coupleId])).rows[0].id;
  ours = await add(COUPLE);
  anas = await add(null);
});

const event = (calendarId: string, extra = {}) => ({
  calendar_id: calendarId,
  title: "Cena, mi preciosa ❤️",
  description: "",
  notes: "",
  location: "",
  starts_at: "2027-01-05T01:00:00Z",
  ends_at: "2027-01-05T03:00:00Z",
  is_all_day: false,
  time_zone: "America/Guatemala",
  recurrence_rule: null,
  visibility: "calendar",
  ...extra,
});

const save = async (user: string | null, value: object, people: string[] = [], guests: string[] = [], minutes: number | null = null) =>
  (await as<{ id: string }>(user, "select save_event($1, $2, $3, $4) as id", [JSON.stringify(value), people, guests, minutes])).rows[0].id;
const count = async (user: string, table: string) => (await as(user, `select 1 from ${table}`)).rows.length;

describe("save_event", () => {
  it("saves the text untouched, with its people and only my reminder", async () => {
    const id = await save(ANA, event(ours), [ANA, LEO], ["Mamá"], 60);
    expect((await as(LEO, "select title from events")).rows).toEqual([{ title: "Cena, mi preciosa ❤️" }]);
    expect(await count(LEO, "event_participants")).toBe(3);
    expect([await count(ANA, "event_reminders"), await count(LEO, "event_reminders")]).toEqual([1, 0]);

    await save(LEO, event(ours, { id, title: "Brunch" }), [LEO], [], 10);
    expect((await as(ANA, "select title, created_by from events")).rows).toEqual([{ title: "Brunch", created_by: ANA }]);
    expect(await count(ANA, "event_participants")).toBe(1);
    expect((await as(ANA, "select minutes_before from event_reminders")).rows).toEqual([{ minutes_before: 60 }]);
  });

  it("gives no way around the privacy of an event", async () => {
    const id = await save(ANA, event(ours, { visibility: "private" }));
    await expect(save(LEO, event(ours, { id }))).rejects.toThrow(/event_not_found/);
    await expect(save(LEO, event(anas))).rejects.toThrow();
    await expect(save(STRANGER, event(ours))).rejects.toThrow();
    await expect(save(null, event(ours))).rejects.toThrow(/permission denied/);
    await expect(save(ANA, event(ours), [STRANGER])).rejects.toThrow();
    const shared = await save(ANA, event(ours));
    await expect(save(LEO, event(ours, { id: shared, visibility: "private" }))).rejects.toThrow();
    expect(await count(LEO, "events")).toBe(1);
  });

  it("leaves nothing behind when a part fails", async () => {
    await expect(save(ANA, event(ours), [ANA], [], 999_999)).rejects.toThrow();
    expect(await count(ANA, "events")).toBe(0);
  });

  it("only accepts repetition rules and all-day dates the app understands", async () => {
    await save(ANA, event(ours, { recurrence_rule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270601" }));
    await expect(save(ANA, event(ours, { recurrence_rule: "every so often" }))).rejects.toThrow(/recurrence_rule_format/);
    await save(ANA, event(ours, { is_all_day: true, starts_at: "2027-01-05T00:00:00Z", ends_at: "2027-01-06T00:00:00Z" }));
    await expect(save(ANA, event(ours, { is_all_day: true }))).rejects.toThrow(/all_day/);
  });
});

describe("shared calendars", () => {
  it("cannot be deleted or closed while they hold events of the partner", async () => {
    await save(LEO, event(ours, { visibility: "private" }));
    await expect(as(ANA, "delete from calendars where id = $1", [ours])).rejects.toThrow(/calendar_has_partner_events/);
    await expect(as(ANA, "update calendars set couple_id = null where id = $1", [ours])).rejects.toThrow(/calendar_has_partner_events/);
    await as(ANA, "update calendars set name = 'Nuestro' where id = $1", [ours]);
    await as(LEO, "delete from events");
    expect((await as(ANA, "delete from calendars where id = $1", [ours])).affectedRows).toBe(1);
  });
});

import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];

beforeAll(async () => {
  ({ db, as } = await createDatabase());
});
beforeEach(() => db.exec("truncate tasks, calendars, notifications cascade"));

const task = (extra = {}) => ({ title: "Comprar flores 💐", notes: "", priority: "normal", category: "", due_on: null, assigned_to: null, event_id: null, ...extra });
const save = async (user: string | null, value: object, shared = false, remindAt: string | null = null) =>
  (await as<{ id: string }>(user, "select save_task($1, $2, $3) as id", [JSON.stringify(value), shared, remindAt])).rows[0].id;
const count = async (user: string, table: string) => (await as(user, `select 1 from ${table}`)).rows.length;

async function addEvent(user: string, visibility: string) {
  const calendar = await as<{ id: string }>(ANA, "insert into calendars (name, color, couple_id) values ('Us', '#d4537a', $1) returning id", [COUPLE]);
  const { rows } = await as<{ id: string }>(
    user,
    "insert into events (calendar_id, title, starts_at, ends_at, visibility) values ($1, 'Dinner', now(), now(), $2) returning id",
    [calendar.rows[0].id, visibility],
  );
  return rows[0].id;
}

describe("save_task", () => {
  it("never lets the partner reach a private to-do, even knowing its id", async () => {
    const id = await save(ANA, task(), false, "2027-01-05T15:00:00Z");
    expect((await as(LEO, "select * from tasks where id = $1", [id])).rows).toEqual([]);
    await expect(save(LEO, task({ id, title: "mine now" }))).rejects.toThrow(/task_not_found/);
    await expect(save(LEO, task({ id }), true)).rejects.toThrow(/task_not_found/);
    expect((await as(LEO, "update tasks set completed_at = now() where id = $1", [id])).affectedRows).toBe(0);
    expect((await as(LEO, "delete from tasks where id = $1", [id])).affectedRows).toBe(0);
    await expect(as(LEO, "insert into task_reminders (task_id, remind_at) values ($1, now())", [id])).rejects.toThrow();
    expect(await count(LEO, "task_reminders")).toBe(0);
    expect((await as(ANA, "select title from tasks")).rows).toEqual([{ title: "Comprar flores 💐" }]);
  });

  it("shares with the partner, who keeps their own reminder", async () => {
    const id = await save(ANA, task(), true, "2027-01-05T15:00:00Z");
    await save(LEO, task({ id, title: "Flores y vino" }), true, "2027-01-05T18:00:00Z");
    expect((await as(ANA, "select title, owner_id from tasks")).rows).toEqual([{ title: "Flores y vino", owner_id: ANA }]);
    expect((await as(ANA, "select remind_at from task_reminders")).rows).toEqual([{ remind_at: new Date("2027-01-05T15:00:00Z") }]);
    await expect(save(LEO, task({ id }), false)).rejects.toThrow();
    await expect(save(STRANGER, task({ id }), true)).rejects.toThrow(/task_not_found/);
    await save(ANA, task({ id }), false);
    expect(await count(LEO, "tasks")).toBe(0);
  });

  it("is closed to visitors", async () => {
    await expect(save(null, task())).rejects.toThrow(/permission denied/);
  });
});

describe("completing", () => {
  it("records who did it, and reopening clears it", async () => {
    const id = await save(ANA, task(), true);
    await as(LEO, "update tasks set completed_at = '2000-01-01', completed_by = $2 where id = $1", [id, ANA]);
    const done = (await as<{ completed_by: string; completed_at: Date }>(ANA, "select completed_by, completed_at from tasks")).rows[0];
    expect(done.completed_by).toBe(LEO);
    expect(done.completed_at.getFullYear()).toBeGreaterThan(2000);
    await as(ANA, "update tasks set title = 'x' where id = $1", [id]);
    expect((await as(ANA, "select completed_by from tasks")).rows).toEqual([{ completed_by: LEO }]);
    await as(ANA, "update tasks set completed_at = null where id = $1", [id]);
    expect((await as(ANA, "select completed_by, completed_at from tasks")).rows).toEqual([{ completed_by: null, completed_at: null }]);
  });
});

describe("a to-do linked to an event", () => {
  it("cannot point to an event its author cannot see", async () => {
    const event = await addEvent(ANA, "private");
    await expect(save(LEO, task({ event_id: event }))).rejects.toThrow(/linked item/);
    await expect(save(STRANGER, task({ event_id: event }))).rejects.toThrow(/linked item/);
    await save(ANA, task({ event_id: event }));
  });

  it("can still be ticked off by the partner when the event is private", async () => {
    const event = await addEvent(ANA, "private");
    const id = await save(ANA, task({ event_id: event }), true);
    expect((await as(LEO, "update tasks set completed_at = now() where id = $1", [id])).affectedRows).toBe(1);
    await save(LEO, task({ id, event_id: event, title: "x" }), true);
    expect(await count(LEO, "events")).toBe(0);
  });

  it("outlives the event", async () => {
    const event = await addEvent(ANA, "calendar");
    await save(ANA, task({ event_id: event }), true);
    await as(ANA, "delete from events");
    expect((await as(LEO, "select event_id from tasks")).rows).toEqual([{ event_id: null }]);
  });
});

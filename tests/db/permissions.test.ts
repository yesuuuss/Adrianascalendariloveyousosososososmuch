import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, OTHER_COUPLE, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];

beforeAll(async () => {
  ({ db, as } = await createDatabase());
});

beforeEach(async () => {
  await db.exec(`truncate calendars, tasks, notes, sticky_notes, love_notes, important_dates,
    trips, reminders, menstrual_cycles, menstrual_day_logs, menstrual_settings, notifications cascade`);
});

/** Minimal valid insert for every table that can be private or shared. */
const SHAREABLE: Record<string, { columns: string; values: string; edit: string }> = {
  calendars: { columns: "name, color", values: "'Work', '#4A7BC8'", edit: "name = 'x'" },
  tasks: { columns: "title", values: "'Task'", edit: "title = 'x'" },
  notes: { columns: "body", values: "'Note'", edit: "body = 'x'" },
  sticky_notes: { columns: "body", values: "'Sticky'", edit: "body = 'x'" },
  important_dates: { columns: "name, happens_on", values: "'Day', '2027-01-01'", edit: "name = 'x'" },
  trips: { columns: "name, starts_on, ends_on", values: "'Trip', '2027-01-01', '2027-01-02'", edit: "name = 'x'" },
  reminders: { columns: "title, remind_at", values: "'Ping', now()", edit: "title = 'x'" },
};

async function insert(table: string, user: string, coupleId: string | null) {
  const { columns, values } = SHAREABLE[table];
  const { rows } = await as<{ id: string }>(
    user,
    `insert into ${table} (${columns}, couple_id) values (${values}, $1) returning id`,
    [coupleId],
  );
  return rows[0].id;
}

describe.each(Object.keys(SHAREABLE))("%s", (table) => {
  const { edit, columns, values } = SHAREABLE[table];

  it("keeps a private row from the partner, even with its id", async () => {
    const id = await insert(table, ANA, null);
    expect((await as(ANA, `select id from ${table} where id = $1`, [id])).rows).toHaveLength(1);
    expect((await as(LEO, `select id from ${table} where id = $1`, [id])).rows).toHaveLength(0);
    expect((await as(LEO, `update ${table} set ${edit} where id = $1`, [id])).affectedRows).toBe(0);
    expect((await as(LEO, `delete from ${table} where id = $1`, [id])).affectedRows).toBe(0);
  });

  it("lets both partners, and nobody else, use a shared row", async () => {
    const id = await insert(table, ANA, COUPLE);
    expect((await as(LEO, `update ${table} set ${edit} where id = $1`, [id])).affectedRows).toBe(1);
    expect((await as(STRANGER, `select id from ${table} where id = $1`, [id])).rows).toHaveLength(0);
    expect((await as(STRANGER, `update ${table} set ${edit} where id = $1`, [id])).affectedRows).toBe(0);
  });

  it("does not let the partner take over or hide a shared row", async () => {
    const id = await insert(table, ANA, COUPLE);
    await expect(as(LEO, `update ${table} set couple_id = null where id = $1`, [id])).rejects.toThrow();
    await expect(as(LEO, `update ${table} set owner_id = $2 where id = $1`, [id, LEO])).rejects.toThrow();
    expect((await as(ANA, `update ${table} set couple_id = null where id = $1`, [id])).affectedRows).toBe(1);
  });

  it("rejects writing into another couple or as someone else", async () => {
    await expect(insert(table, STRANGER, COUPLE)).rejects.toThrow();
    await expect(insert(table, ANA, OTHER_COUPLE)).rejects.toThrow();
    await expect(
      as(LEO, `insert into ${table} (${columns}, owner_id) values (${values}, $1)`, [ANA]),
    ).rejects.toThrow();
  });
});

describe("menstrual data", () => {
  it.each([
    ["menstrual_cycles", "started_on", "'2027-01-01'"],
    ["menstrual_day_logs", "logged_on", "'2027-01-01'"],
    ["menstrual_settings", "cycle_length_days", "28"],
  ])("%s is visible only to its owner", async (table, column, value) => {
    await as(ANA, `insert into ${table} (${column}) values (${value})`);
    expect((await as(ANA, `select * from ${table}`)).rows).toHaveLength(1);
    expect((await as(LEO, `select * from ${table}`)).rows).toHaveLength(0);
    expect((await as(LEO, `update ${table} set ${column} = ${value}`)).affectedRows).toBe(0);
    expect((await as(LEO, `delete from ${table}`)).affectedRows).toBe(0);
  });

  it("cannot live in a shared calendar", async () => {
    await expect(
      as(ANA, "insert into calendars (name, color, kind, couple_id) values ('Cycle', '#E78FB0', 'cycle', $1)", [COUPLE]),
    ).rejects.toThrow(/cycle_calendar_is_private/);
  });
});

describe("events", () => {
  const addEvent = (user: string, calendarId: string) =>
    as<{ id: string }>(
      user,
      "insert into events (calendar_id, title, starts_at, ends_at) values ($1, 'Dinner', now(), now()) returning id",
      [calendarId],
    );

  it("follow the privacy of their calendar", async () => {
    const secret = await insert("calendars", ANA, null);
    const ours = await insert("calendars", ANA, COUPLE);
    await addEvent(ANA, secret);
    await addEvent(ANA, ours);
    expect((await as(LEO, "select id from events")).rows).toHaveLength(1);
    expect((await as(STRANGER, "select id from events")).rows).toHaveLength(0);
    await expect(addEvent(LEO, secret)).rejects.toThrow();
    await addEvent(LEO, ours);
    expect((await as(ANA, "select id from events")).rows).toHaveLength(3);
  });

  it("do not leak through participants, exceptions or reminders", async () => {
    const secret = await insert("calendars", ANA, null);
    const id = (await addEvent(ANA, secret)).rows[0].id;
    await as(ANA, "insert into event_participants (event_id, guest_name) values ($1, 'Eva')", [id]);
    await as(ANA, "insert into event_exceptions (event_id, original_starts_at) values ($1, now())", [id]);
    expect((await as(LEO, "select * from event_participants")).rows).toHaveLength(0);
    expect((await as(LEO, "select * from event_exceptions")).rows).toHaveLength(0);
    await expect(
      as(LEO, "insert into reminders (title, remind_at, event_id) values ('x', now(), $1)", [id]),
    ).rejects.toThrow();
  });

  it("hiding a calendar does not change it for the partner", async () => {
    const ours = await insert("calendars", ANA, COUPLE);
    await as(LEO, "insert into calendar_visibility (calendar_id, is_visible) values ($1, false)", [ours]);
    expect((await as(ANA, "select * from calendar_visibility")).rows).toHaveLength(0);
  });
});

describe("tasks", () => {
  it("can be assigned to the partner only when shared", async () => {
    const sql = "insert into tasks (title, couple_id, assigned_to) values ('Tickets', $1, $2)";
    await as(ANA, sql, [COUPLE, LEO]);
    await expect(as(ANA, sql, [null, LEO])).rejects.toThrow();
    await expect(as(ANA, sql, [COUPLE, STRANGER])).rejects.toThrow();
  });
});

describe("notes between partners", () => {
  const write = (user: string, to: string) =>
    as(user, "insert into love_notes (couple_id, recipient_id, body) values ($1, $2, 'Hi')", [COUPLE, to]);

  it("only the recipient can mark one as read, and nobody can rewrite it", async () => {
    await write(LEO, ANA);
    expect((await as(LEO, "update love_notes set read_at = now()")).affectedRows).toBe(0);
    expect((await as(ANA, "update love_notes set read_at = now()")).affectedRows).toBe(1);
    await expect(as(ANA, "update love_notes set body = 'changed'")).rejects.toThrow();
    expect((await as(STRANGER, "select * from love_notes")).rows).toHaveLength(0);
  });

  it("cannot be forged or sent from outside the couple", async () => {
    await expect(write(STRANGER, ANA)).rejects.toThrow();
    await expect(
      as(LEO, "insert into love_notes (couple_id, author_id, recipient_id, body) values ($1, $2, $3, 'x')", [COUPLE, ANA, LEO]),
    ).rejects.toThrow();
  });
});

describe("whole database", () => {
  it("has row level security on every table", async () => {
    const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public' and not rowsecurity");
    expect(rows).toEqual([]);
  });

  it("gives visitors who are not signed in no access to any table", async () => {
    const { rows } = await db.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'");
    expect(rows.length).toBeGreaterThan(15);
    for (const { tablename } of rows) {
      await expect(as(null, `select * from ${tablename}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("limits a couple to two people and blocks joining directly", async () => {
    await expect(
      as(STRANGER, "update couple_members set couple_id = $1", [COUPLE]),
    ).rejects.toThrow(/permission denied/);
    await db.exec("insert into auth.users values ('00000000-0000-4000-8000-00000000000d')");
    await db.exec("insert into profiles values ('00000000-0000-4000-8000-00000000000d', 'Third')");
    await expect(
      db.query("insert into couple_members values ('00000000-0000-4000-8000-00000000000d', $1, 3)", [COUPLE]),
    ).rejects.toThrow();
  });

  it("does not let anyone write their own notifications", async () => {
    await expect(
      as(ANA, "insert into notifications (recipient_id, kind, title, dedupe_key) values ($1, 'x', 'x', 'x')", [LEO]),
    ).rejects.toThrow(/permission denied/);
  });
});

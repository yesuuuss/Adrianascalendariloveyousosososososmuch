import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, OTHER_COUPLE, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];

beforeAll(async () => {
  ({ db, as } = await createDatabase());
});

beforeEach(async () => {
  await db.exec(`truncate calendars, tasks, notes, sticky_notes, love_notes, important_dates,
    trips, reminders, menstrual_records, vaults, notifications cascade`);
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

/** Shaped like real encrypted content. The database cannot open it anyway. */
const SEALED = "v1.aXY.Y2lwaGVydGV4dA";

describe("encrypted data", () => {
  it("is visible only to its owner", async () => {
    await as(ANA, "insert into menstrual_records (ciphertext) values ($1)", [SEALED]);
    await as(ANA, "insert into vaults (kdf_salt, kdf_iterations, key_by_passphrase, key_by_recovery_code) values ('s', 600000, $1, $1)", [SEALED]);
    for (const table of ["menstrual_records", "vaults"]) {
      expect((await as(ANA, `select * from ${table}`)).rows).toHaveLength(1);
      expect((await as(LEO, `select * from ${table}`)).rows).toHaveLength(0);
      expect((await as(LEO, `update ${table} set created_at = now()`)).affectedRows).toBe(0);
    }
    expect((await as(LEO, "delete from menstrual_records")).affectedRows).toBe(0);
  });

  it("is rejected when it arrives readable", async () => {
    await expect(as(ANA, "insert into menstrual_records (ciphertext) values ('2027-01-01, cramps')")).rejects.toThrow();
    await expect(as(ANA, "insert into notes (kind, body) values ('diary', 'Dear diary')")).rejects.toThrow(/diary_is_encrypted/);
    await expect(
      as(ANA, "insert into notes (kind, title, ciphertext) values ('diary', 'My secret', $1)", [SEALED]),
    ).rejects.toThrow(/no_readable_copy/);
    await as(ANA, "insert into notes (kind, ciphertext) values ('diary', $1)", [SEALED]);
  });

  it("cannot be shared", async () => {
    await expect(
      as(ANA, "insert into notes (ciphertext, couple_id) values ($1, $2)", [SEALED, COUPLE]),
    ).rejects.toThrow(/encrypted_note_is_private/);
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

  const addWith = async (user: string, calendarId: string, visibility: string) =>
    (
      await as<{ id: string }>(
        user,
        "insert into events (calendar_id, title, starts_at, ends_at, visibility) values ($1, 'Surprise', now(), now(), $2) returning id",
        [calendarId, visibility],
      )
    ).rows[0].id;
  const canSee = async (user: string, id: string) =>
    (await as(user, "select 1 from events where id = $1", [id])).rows.length === 1;

  it("can be private inside a shared calendar, whoever owns the calendar", async () => {
    const ours = await insert("calendars", ANA, COUPLE);
    const fromLeo = await addWith(LEO, ours, "private");
    const fromAna = await addWith(ANA, ours, "private");
    expect([await canSee(LEO, fromLeo), await canSee(ANA, fromLeo)]).toEqual([true, false]);
    expect([await canSee(ANA, fromAna), await canSee(LEO, fromAna)]).toEqual([true, false]);
    expect((await as(ANA, "update events set title = 'x' where id = $1", [fromLeo])).affectedRows).toBe(0);
    expect((await as(ANA, "delete from events where id = $1", [fromLeo])).affectedRows).toBe(0);
  });

  it("can be shared from a private calendar without exposing the rest", async () => {
    const secret = await insert("calendars", ANA, null);
    const shown = await addWith(ANA, secret, "shared");
    const hidden = await addWith(ANA, secret, "calendar");
    expect([await canSee(LEO, shown), await canSee(LEO, hidden), await canSee(STRANGER, shown)]).toEqual([true, false, false]);
    expect((await as(LEO, "select 1 from calendars where id = $1", [secret])).rows).toHaveLength(0);
    expect((await as(LEO, "update events set title = 'x' where id = $1", [shown])).affectedRows).toBe(1);
  });

  it("can only be hidden by the person who created them", async () => {
    const ours = await insert("calendars", ANA, COUPLE);
    const leosOwn = await insert("calendars", LEO, null);
    const id = await addWith(ANA, ours, "calendar");
    await expect(as(LEO, "update events set visibility = 'private' where id = $1", [id])).rejects.toThrow();
    await expect(as(LEO, "update events set calendar_id = $2 where id = $1", [id, leosOwn])).rejects.toThrow();
    expect((await as(ANA, "update events set visibility = 'private' where id = $1", [id])).affectedRows).toBe(1);
    expect(await canSee(LEO, id)).toBe(false);
  });

  it("cannot be placed in someone else's calendar or in a menstrual one", async () => {
    const strangers = await insert("calendars", STRANGER, null);
    await expect(addWith(ANA, strangers, "private")).rejects.toThrow();
    const cycle = await as<{ id: string }>(ANA, "insert into calendars (name, color, kind) values ('Cycle', '#E78FB0', 'cycle') returning id");
    await expect(addWith(ANA, cycle.rows[0].id, "calendar")).rejects.toThrow();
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

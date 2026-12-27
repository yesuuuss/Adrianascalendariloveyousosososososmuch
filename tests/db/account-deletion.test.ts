import { beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];

/** One private and one shared row in every table, all created by Leo. */
const ITEMS: Record<string, [columns: string, values: string]> = {
  tasks: ["title", "'x'"],
  notes: ["body", "'x'"],
  sticky_notes: ["body", "'x'"],
  important_dates: ["name, happens_on", "'x', '2027-01-01'"],
  trips: ["name, starts_on, ends_on", "'x', '2027-01-01', '2027-01-02'"],
  reminders: ["title, remind_at", "'x', now()"],
};

const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
const addEvent = (user: string, calendarId: string, title: string, visibility = "calendar") =>
  as(user, "insert into events (calendar_id, title, starts_at, ends_at, visibility) values ($1, $2, now(), now(), $3)", [calendarId, title, visibility]);

beforeEach(async () => {
  ({ db, as } = await createDatabase());
  for (const [table, [columns, values]] of Object.entries(ITEMS)) {
    for (const couple of [null, COUPLE]) await as(LEO, `insert into ${table} (${columns}, couple_id) values (${values}, $1)`, [couple]);
  }
  const calendar = async (couple: string | null) =>
    (await as<{ id: string }>(LEO, "insert into calendars (name, color, couple_id) values ('C', '#4a7bc8', $1) returning id", [couple])).rows[0].id;
  const [secret, ours] = [await calendar(null), await calendar(COUPLE)];
  await addEvent(LEO, ours, "together");
  await addEvent(LEO, ours, "leo only", "private");
  await addEvent(LEO, secret, "leo work");
  await addEvent(LEO, secret, "shown to ana", "shared");
  await addEvent(ANA, ours, "ana only", "private");
  await as(LEO, "insert into love_notes (couple_id, recipient_id, body) values ($1, $2, 'Te amo, beautiful')", [COUPLE, ANA]);
  await as(LEO, "insert into menstrual_records (ciphertext) values ('v1.a.b')");
  await as(LEO, "insert into vaults (kdf_salt, kdf_iterations, key_by_passphrase, key_by_recovery_code) values ('s', 600000, 'v1.a.b', 'v1.a.b')");
  await as(LEO, "select save_push_subscription('https://push.example/leo', 'k', 'a')");
  await as(LEO, "insert into task_reminders (task_id, remind_at) select id, now() from tasks");
  await as(LEO, "update profiles set partner_nicknames = '{gorgeous}' where id = $1", [LEO]);
});

const remove = (user: string) => as(user, "select delete_my_account()");

describe("when one of the two deletes their account", () => {
  beforeEach(() => remove(LEO));

  it("keeps everything shared, still signed with their name", async () => {
    for (const table of Object.keys(ITEMS)) {
      expect((await as(ANA, `select owner_id from ${table}`)).rows, table).toEqual([{ owner_id: LEO }]);
      expect((await as(ANA, `update ${table} set couple_id = couple_id`)).affectedRows, table).toBe(1);
    }
    expect((await as(ANA, "select title from events order by title")).rows.map((row) => row.title)).toEqual(["ana only", "shown to ana", "together"]);
    expect((await as(ANA, "select body, author_id from love_notes")).rows).toEqual([{ body: "Te amo, beautiful", author_id: LEO }]);
    expect((await as(ANA, "select display_name from profiles where id = $1", [LEO])).rows).toEqual([{ display_name: "Leo" }]);
  });

  it("erases everything private", async () => {
    for (const table of [...Object.keys(ITEMS), "calendars"]) {
      expect(await rows(`select 1 from ${table} where owner_id = '${LEO}' and couple_id is null`), table).toEqual([]);
    }
    expect(await rows("select title from events where title like 'leo%'")).toEqual([]);
    for (const table of ["menstrual_records", "vaults", "push_subscriptions", "task_reminders"]) expect(await rows(`select 1 from ${table}`)).toEqual([]);
    expect(await rows(`select 1 from user_settings where user_id = '${LEO}'`)).toEqual([]);
    expect(await rows(`select 1 from auth.users where id = '${LEO}'`)).toEqual([]);
    expect(await rows(`select partner_nicknames from profiles where id = '${LEO}'`)).toEqual([{ partner_nicknames: [] }]);
  });

  it("closes the shared space to them, even with a session still open", async () => {
    for (const table of ["tasks", "love_notes", "couple_members"]) {
      const { rows: seen } = await as(LEO, `select * from ${table} where couple_id is not null`);
      expect(seen.filter((row) => row.owner_id !== LEO), table).toEqual([]);
    }
  });

  it("does not open the shared space to somebody new", async () => {
    await expect(as(ANA, "select create_couple_invite()")).rejects.toThrow(/already_paired/);
  });
});

describe("shared spaces that both left", () => {
  it("wait 30 days and are then erased completely", async () => {
    await remove(LEO);
    await remove(ANA);
    expect(await rows("select app.erase_abandoned_couples() as total")).toEqual([{ total: 0 }]);
    expect(await rows("select 1 from love_notes")).toHaveLength(1);
    await db.exec(`update couples set empty_since = now() - interval '31 days' where id = '${COUPLE}'`);
    expect(await rows("select app.erase_abandoned_couples() as total")).toEqual([{ total: 1 }]);
    for (const table of [...Object.keys(ITEMS), "love_notes", "events"]) expect(await rows(`select 1 from ${table}`), table).toEqual([]);
    expect(await rows("select display_name from profiles")).toEqual([{ display_name: "Stranger" }]);
  });
});

describe("protections", () => {
  it("apply the same rules when the account is deleted from the dashboard", async () => {
    await db.exec(`delete from auth.users where id = '${LEO}'`);
    expect((await as(ANA, "select 1 from tasks")).rows).toHaveLength(1);
    expect(await rows("select 1 from vaults")).toEqual([]);
  });

  it("stop shared content from disappearing with a person or a couple", async () => {
    await expect(db.exec(`delete from profiles where id = '${LEO}'`)).rejects.toThrow();
    await expect(db.exec(`delete from couples where id = '${COUPLE}'`)).rejects.toThrow();
  });

  it("let people delete only their own account", async () => {
    await expect(as(null, "select delete_my_account()")).rejects.toThrow(/permission denied/);
    await expect(as(ANA, "select app.erase_person($1)", [LEO])).rejects.toThrow(/permission denied/);
    await expect(as(ANA, "select app.erase_couple($1)", [COUPLE])).rejects.toThrow(/permission denied/);
  });

  it("leave nothing of someone who never had a partner", async () => {
    await remove(STRANGER);
    expect(await rows(`select 1 from profiles where id = '${STRANGER}'`)).toEqual([]);
    expect(await rows("select 1 from couples")).toHaveLength(1);
  });
});

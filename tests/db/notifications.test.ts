import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ANA, COUPLE, createDatabase, LEO, STRANGER } from "./harness";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];
let asJob: Awaited<ReturnType<typeof createDatabase>>["asJob"];

beforeAll(async () => {
  ({ db, as, asJob } = await createDatabase());
});
beforeEach(async () => {
  await db.exec(`truncate tasks, calendars, reminders, love_notes, sticky_notes, notifications, push_subscriptions cascade;
    update user_settings set notification_preferences = '{}', time_zone = 'America/Guatemala'`);
});

type Bell = { kind: string; subject_title: string | null; amount: number | null };
const bell = async (user: string) => (await as<Bell>(user, "select kind, subject_title, amount from my_notifications order by created_at")).rows;
const addTask = async (user: string, title: string, columns: Record<string, unknown> = {}) => {
  const names = ["title", ...Object.keys(columns)];
  const { rows } = await as<{ id: string }>(
    user,
    `insert into tasks (${names.join(", ")}) values (${names.map((_, index) => `$${index + 1}`).join(", ")}) returning id`,
    [title, ...Object.values(columns)],
  );
  return rows[0].id;
};
const subscribe = (user: string, endpoint: string) => as(user, "select save_push_subscription($1, 'key', 'secret')", [endpoint]);
type Push = { id: string; endpoint: string; kind: string; actor_name: string | null; subject_title: string | null };
const claim = async () => (await asJob<Push>("select * from job_claim_pushes()")).rows;

describe("what the partner does", () => {
  it("notifies about notes, shared stickies and assigned to-dos, only the partner", async () => {
    await as(LEO, "insert into love_notes (couple_id, recipient_id, body) values ($1, $2, 'Buenos días')", [COUPLE, ANA]);
    await as(LEO, "insert into sticky_notes (body, couple_id) values ('hi', $1), ('for me', null)", [COUPLE]);
    await addTask(LEO, "Tickets", { couple_id: COUPLE, assigned_to: ANA });
    await addTask(LEO, "Mine", { couple_id: COUPLE, assigned_to: LEO });
    await addTask(LEO, "Anyone", { couple_id: COUPLE });
    expect(await bell(ANA)).toEqual([
      { kind: "love_note", subject_title: null, amount: null },
      { kind: "sticky_note", subject_title: null, amount: null },
      { kind: "task_assigned", subject_title: "Tickets", amount: null },
    ]);
    expect(await bell(LEO)).toEqual([]);
    expect(await bell(STRANGER)).toEqual([]);
  });

  it("takes the title back when the item turns private", async () => {
    const id = await addTask(LEO, "Ring shopping", { couple_id: COUPLE, assigned_to: ANA });
    await as(LEO, "update tasks set couple_id = null, assigned_to = null where id = $1", [id]);
    expect(await bell(ANA)).toEqual([{ kind: "task_assigned", subject_title: null, amount: null }]);
  });

  it("can be marked as read, but not rewritten or read by the other", async () => {
    await addTask(LEO, "Tickets", { couple_id: COUPLE, assigned_to: ANA });
    expect((await as(LEO, "update notifications set read_at = now()")).affectedRows).toBe(0);
    expect((await as(ANA, "update notifications set read_at = now()")).affectedRows).toBe(1);
    await expect(as(ANA, "update notifications set subject_id = null")).rejects.toThrow(/permission denied/);
  });
});

describe("the background job", () => {
  it("is closed to people", async () => {
    for (const call of ["job_due_sources()", "job_add_notifications('[]')", "job_add_task_notifications()", "job_claim_pushes()", "job_finish_push(gen_random_uuid(), 'gone')", "job_cleanup()"]) {
      await expect(as(ANA, `select ${call}`), call).rejects.toThrow(/permission denied/);
      await expect(as(null, `select ${call}`), call).rejects.toThrow(/permission denied/);
    }
    await expect(as(ANA, "select app.notify($1, null, 'test', null, 'x')", [LEO])).rejects.toThrow(/permission denied/);
  });

  it("reminds of a to-do once, and not if it is done", async () => {
    const [open, done] = [await addTask(ANA, "Open"), await addTask(ANA, "Done")];
    for (const id of [open, done]) await as(ANA, "insert into task_reminders (task_id, remind_at) values ($1, '2027-01-05T20:00:00Z')", [id]);
    await as(ANA, "update tasks set completed_at = now() where id = $1", [done]);
    const run = async (at: string) => (await asJob<{ n: number }>("select job_add_task_notifications($1) as n", [at])).rows[0].n;
    expect(await run("2027-01-05T19:59:00Z")).toBe(0);
    expect(await run("2027-01-05T20:00:30Z")).toBe(1);
    expect(await run("2027-01-05T20:01:30Z")).toBe(0);
    expect(await run("2027-01-05T22:00:00Z")).toBe(0);
    expect(await bell(ANA)).toEqual([{ kind: "task_reminder", subject_title: "Open", amount: null }]);
  });

  it("sums up what is due at 9 in the morning of each person", async () => {
    const due_on = "2027-01-05";
    await addTask(ANA, "Private", { due_on });
    await addTask(ANA, "For both", { due_on, couple_id: COUPLE });
    await addTask(ANA, "For Leo", { due_on, couple_id: COUPLE, assigned_to: LEO });
    await db.exec(`truncate notifications cascade; update user_settings set time_zone = 'America/Los_Angeles' where user_id = '${LEO}'`);
    const run = (at: string) => asJob("select job_add_task_notifications($1)", [at]);
    await run("2027-01-05T15:00:00Z"); // 9:00 in Guatemala, 7:00 in Los Angeles
    await run("2027-01-05T15:30:00Z");
    expect(await bell(ANA)).toEqual([{ kind: "tasks_due", subject_title: null, amount: 2 }]);
    expect(await bell(LEO)).toEqual([]);
    await run("2027-01-05T17:05:00Z");
    expect(await bell(LEO)).toEqual([{ kind: "tasks_due", subject_title: null, amount: 2 }]);
  });

  it("agrees with row level security about who can see an event", async () => {
    const calendar = async (couple: string | null) =>
      (await as<{ id: string }>(ANA, "insert into calendars (name, color, couple_id) values ('C', '#4a7bc8', $1) returning id", [couple])).rows[0].id;
    for (const id of [await calendar(null), await calendar(COUPLE)]) {
      for (const visibility of ["calendar", "private", "shared"]) {
        await as(ANA, "insert into events (calendar_id, title, starts_at, ends_at, visibility) values ($1, 'x', now(), now(), $2)", [id, visibility]);
      }
    }
    const { rows: all } = await db.query<{ id: string }>("select id from events");
    expect(all).toHaveLength(6);
    for (const person of [ANA, LEO, STRANGER]) {
      const visible = (await as<{ id: string }>(person, "select id from events order by id")).rows;
      const claimed = (await db.query("select id from events where app.can_see_event($1, id) order by id", [person])).rows;
      expect(claimed).toEqual(visible);
    }
  });

  it("stops reminding of an event that is no longer shared", async () => {
    const { rows } = await as<{ id: string }>(ANA, "insert into calendars (name, color, couple_id) values ('C', '#4a7bc8', $1) returning id", [COUPLE]);
    const event = (await as<{ id: string }>(ANA, "insert into events (calendar_id, title, starts_at, ends_at) values ($1, 'x', now(), now()) returning id", [rows[0].id])).rows[0].id;
    await as(LEO, "insert into event_reminders (event_id, minutes_before) values ($1, 10)", [event]);
    const sources = async () => (await asJob<{ s: { events: unknown[] } }>("select job_due_sources() as s")).rows[0].s.events;
    expect(await sources()).toHaveLength(1);
    await as(ANA, "update events set visibility = 'private'");
    expect(await sources()).toHaveLength(0);
  });
});

describe("phone notifications", () => {
  it("queue one per device, without titles unless the person wants them", async () => {
    await subscribe(ANA, "https://push.example/phone");
    await subscribe(ANA, "https://push.example/laptop");
    await subscribe(LEO, "https://push.example/leo");
    await addTask(LEO, "Tickets", { couple_id: COUPLE, assigned_to: ANA });
    const pushes = await claim();
    expect(pushes.map(({ endpoint }) => endpoint).sort()).toEqual(["https://push.example/laptop", "https://push.example/phone"]);
    expect(pushes[0]).toMatchObject({ kind: "task_assigned", actor_name: "Leo", subject_title: null });
    expect(await claim()).toEqual([]); // Taken: not sent twice while in progress.

    await as(ANA, "update user_settings set notification_preferences = '{\"showTitles\": true}'");
    await addTask(LEO, "Cake", { couple_id: COUPLE, assigned_to: ANA });
    expect((await claim())[0].subject_title).toBe("Cake");
  });

  it("respect muted kinds, and still show them in the bell", async () => {
    await subscribe(ANA, "https://push.example/phone");
    await as(ANA, "update user_settings set notification_preferences = '{\"muted\": [\"task_assigned\"]}'");
    await addTask(LEO, "Tickets", { couple_id: COUPLE, assigned_to: ANA });
    expect(await claim()).toEqual([]);
    expect(await bell(ANA)).toHaveLength(1);
  });

  it("are dropped when the item is deleted or turns private first", async () => {
    await subscribe(ANA, "https://push.example/phone");
    await as(ANA, "update user_settings set notification_preferences = '{\"showTitles\": true}'");
    const id = await addTask(LEO, "Ring", { couple_id: COUPLE, assigned_to: ANA });
    await as(LEO, "update tasks set couple_id = null, assigned_to = null where id = $1", [id]);
    expect(await claim()).toEqual([]);
  });

  it("retry later, and forget a device that is gone", async () => {
    await subscribe(ANA, "https://push.example/phone");
    await addTask(LEO, "Tickets", { couple_id: COUPLE, assigned_to: ANA });
    const [first] = await claim();
    await asJob("select job_finish_push($1, 'retry')", [first.id]);
    expect(await claim()).toEqual([]);
    await db.exec("update push_deliveries set next_attempt_at = now()");
    const [again] = await claim();
    expect(again.id).toBe(first.id);
    await asJob("select job_finish_push($1, 'gone')", [again.id]);
    expect((await as(ANA, "select 1 from push_subscriptions")).rows).toEqual([]);
  });

  it("follow whoever signed in last on a shared browser", async () => {
    await subscribe(LEO, "https://push.example/family-laptop");
    await subscribe(ANA, "https://push.example/family-laptop");
    expect((await as(LEO, "select 1 from push_subscriptions")).rows).toEqual([]);
    expect((await as(ANA, "select 1 from push_subscriptions")).rows).toHaveLength(1);
    await expect(as(null, "select save_push_subscription('https://x', 'k', 's')")).rejects.toThrow(/permission denied/);
  });
});

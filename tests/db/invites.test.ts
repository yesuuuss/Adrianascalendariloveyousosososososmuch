import { beforeEach, describe, expect, it } from "vitest";
import { createDatabase } from "./harness";

const EVA = "00000000-0000-4000-8000-0000000000e1";
const TOM = "00000000-0000-4000-8000-0000000000e2";
const ZOE = "00000000-0000-4000-8000-0000000000e3";

let db: Awaited<ReturnType<typeof createDatabase>>["db"];
let as: Awaited<ReturnType<typeof createDatabase>>["as"];

beforeEach(async () => {
  ({ db, as } = await createDatabase());
  for (const id of [EVA, TOM, ZOE]) {
    await db.query("insert into auth.users values ($1)", [id]);
    await as(id, "insert into profiles (id, display_name) values ($1, 'New')", [id]);
  }
});

const invite = async (user: string) =>
  (await as<{ code: string }>(user, "select create_couple_invite() as code")).rows[0].code;
const accept = (user: string, code: string) => as(user, "select accept_couple_invite($1)", [code]);
const presets = async (user: string) =>
  (await as<{ preset: string }>(user, "select preset from calendars order by preset")).rows.map((row) => row.preset);

describe("new profile", () => {
  it("starts with private calendars and settings", async () => {
    expect(await presets(EVA)).toEqual(["cycle", "personal", "university", "work"]);
    expect((await as(EVA, "select * from calendars where couple_id is not null")).rows).toEqual([]);
    expect((await as(EVA, "select * from user_settings")).rows).toHaveLength(1);
  });
});

describe("invites", () => {
  it("joins two people, who then share only the shared calendars", async () => {
    const code = await invite(EVA);
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
    await accept(TOM, ` ${code.toLowerCase()} `);
    for (const person of [EVA, TOM]) {
      expect((await as(person, "select id from profiles")).rows).toHaveLength(2);
      expect((await as(person, "select id from calendars where couple_id is not null")).rows).toHaveLength(3);
      expect(await presets(person)).toHaveLength(7);
    }
  });

  it("works once and leaves no room for a third person", async () => {
    const code = await invite(EVA);
    await accept(TOM, code);
    await expect(accept(ZOE, code)).rejects.toThrow(/invite_invalid/);
    await expect(invite(EVA)).rejects.toThrow(/already_paired/);
    const other = await invite(ZOE);
    await expect(accept(TOM, other)).rejects.toThrow(/already_paired/);
  });

  it("rejects wrong, own, replaced and expired codes", async () => {
    const first = await invite(EVA);
    const second = await invite(EVA);
    await expect(accept(TOM, "AAAAA-AAAAA")).rejects.toThrow(/invite_invalid/);
    await expect(accept(TOM, first)).rejects.toThrow(/invite_invalid/);
    await expect(accept(EVA, second)).rejects.toThrow(/invite_own/);
    await db.exec("update couple_invites set expires_at = now() - interval '1 second'");
    await expect(accept(TOM, second)).rejects.toThrow(/invite_invalid/);
  });

  it("does not trap two people who both created an invite", async () => {
    const code = await invite(EVA);
    await invite(TOM);
    const { rows } = await as<{ couple_id: string }>(TOM, "select couple_id from couple_members");
    await as(TOM, "insert into tasks (title, couple_id) values ('Tickets', $1)", [rows[0].couple_id]);
    await accept(TOM, code);
    expect((await as(EVA, "select title from tasks")).rows).toEqual([{ title: "Tickets" }]);
    expect((await as(TOM, "select id from calendars where couple_id is not null")).rows).toHaveLength(3);
  });

  it("never exposes codes or lets visitors use them", async () => {
    await invite(EVA);
    await expect(as(EVA, "select * from couple_invites")).rejects.toThrow(/permission denied/);
    await expect(as(null, "select create_couple_invite()")).rejects.toThrow(/permission denied/);
    await expect(as(null, "select accept_couple_invite('x')")).rejects.toThrow(/permission denied/);
  });
});

describe("nicknames", () => {
  it("are read by the partner but written only by their author", async () => {
    await accept(TOM, await invite(EVA));
    await as(EVA, "update profiles set partner_nicknames = '{sunshine}' where id = $1", [EVA]);
    expect((await as(TOM, "select partner_nicknames from profiles where id = $1", [EVA])).rows).toEqual([{ partner_nicknames: ["sunshine"] }]);
    expect((await as(TOM, "update profiles set partner_nicknames = '{}' where id = $1", [EVA])).affectedRows).toBe(0);
    expect((await as(ZOE, "select * from profiles where id = $1", [EVA])).rows).toEqual([]);
  });
});

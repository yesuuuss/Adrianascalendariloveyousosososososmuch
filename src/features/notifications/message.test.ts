import { describe, expect, it } from "vitest";
import { KINDS } from "./kinds";
import { messageFor, pushPayload } from "./message";

const facts = { id: "n", actorName: "Leo", subjectId: "s", subjectTitle: "Leo's gift", occurrenceOn: "2027-01-05", amount: 2 };

describe("messages", () => {
  it("lead to the exact item, inside the app", () => {
    const urls = Object.fromEntries(KINDS.map((kind) => [kind, messageFor({ ...facts, kind }).url]));
    expect(urls).toMatchObject({
      event_reminder: "/calendar?view=day&date=2027-01-05&plan=s",
      task_reminder: "/tasks?task=s",
      love_note: "/us?note=s",
      sticky_note: "/notes?sticky=s",
      tasks_due: "/tasks?filter=today",
    });
    for (const url of Object.values(urls)) expect(url).toMatch(/^\/[a-z]/);
  });

  it("make sense without the title, and never invent one", () => {
    for (const kind of KINDS) {
      const { title, body } = messageFor({ ...facts, kind, subjectTitle: null });
      expect(title + body).not.toMatch(/null|undefined|gift/);
      expect(body).not.toBe("");
    }
    expect(messageFor({ ...facts, kind: "tasks_due", amount: 1 }).title).toBe("You have 1 thing due today");
  });

  it("group notes in a row, but keep reminders apart", () => {
    const tag = (kind: "love_note" | "reminder", id: string) => pushPayload({ ...facts, kind, id }).tag;
    expect(tag("love_note", "a")).toBe(tag("love_note", "b"));
    expect(tag("reminder", "a")).not.toBe(tag("reminder", "b"));
  });
});

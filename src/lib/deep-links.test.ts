import { expect, it } from "vitest";
import { safePath } from "./deep-links";

it("only keeps paths inside the app", () => {
  expect(safePath("/tasks?task=abc")).toBe("/tasks?task=abc");
  for (const path of [null, "", "tasks", "//evil.com", "/\\\\evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/\t/evil.com"]) {
    expect(safePath(path), String(path)).toBe("/");
  }
});

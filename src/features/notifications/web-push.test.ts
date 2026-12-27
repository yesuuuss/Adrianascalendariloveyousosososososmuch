import { createECDH, randomBytes } from "node:crypto";
import ece from "http_ece";
import { describe, expect, it, vi } from "vitest";
import * as webpush from "web-push";
import { pushPayload } from "./message";
import { isPushService, sendPush } from "./web-push";

vi.mock("server-only", () => ({}));

const vapid = { subject: "mailto:test@example.com", ...webpush.generateVAPIDKeys() };

/** A device: it has the private half of the keys, like a real browser. */
function createDevice(endpoint = "https://fcm.googleapis.com/fcm/send/device") {
  const curve = createECDH("prime256v1");
  curve.generateKeys();
  const auth = randomBytes(16).toString("base64url");
  return {
    target: { endpoint, p256dh: curve.getPublicKey("base64url"), auth },
    open: (body: Uint8Array) => JSON.parse(ece.decrypt(Buffer.from(body), { version: "aes128gcm", privateKey: curve, authSecret: auth }).toString()),
  };
}

const note = pushPayload({ id: "n1", kind: "love_note", actorName: "Leo", subjectId: "abc", subjectTitle: null, occurrenceOn: null, amount: null });

describe("sendPush", () => {
  it("sends a message that only that device can open", async () => {
    const [device, other] = [createDevice(), createDevice()];
    let body = new Uint8Array();
    let headers = new Headers();
    const outcome = await sendPush(device.target, note, vapid, async (_, init) => {
      body = init!.body as Uint8Array<ArrayBuffer>;
      headers = new Headers(init!.headers);
      return new Response(null, { status: 201 });
    });
    expect(outcome).toBe("sent");
    expect(device.open(body)).toEqual({ title: "💌 Leo te dejó una nota", body: "Tap to read it.", url: "/us?note=abc", tag: "love_note" });
    expect(() => other.open(body)).toThrow();
    expect(Buffer.from(body).toString()).not.toContain("nota");
    expect(headers.get("authorization")).toMatch(/^vapid t=/);
    expect(headers.get("ttl")).toBe("3600");
  });

  it("knows a device that is gone from a service that is busy", async () => {
    const answer = (status: number) => sendPush(createDevice().target, note, vapid, async () => new Response(null, { status }));
    expect(await Promise.all([410, 404, 429, 500].map(answer))).toEqual(["gone", "gone", "retry", "retry"]);
    expect(await sendPush(createDevice().target, note, vapid, () => Promise.reject(new Error("offline")))).toBe("retry");
  });

  it("never calls an address that is not a push service", async () => {
    const send = vi.fn();
    expect(await sendPush(createDevice("https://169.254.169.254/latest").target, note, vapid, send)).toBe("gone");
    expect(send).not.toHaveBeenCalled();
    for (const url of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://fcm.googleapis.com:8080/x", "nonsense"]) {
      expect(isPushService(url), url).toBe(false);
    }
    expect(isPushService("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushService("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
  });
});

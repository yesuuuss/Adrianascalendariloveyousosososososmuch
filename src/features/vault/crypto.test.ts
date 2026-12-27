import { beforeAll, describe, expect, it } from "vitest";
import { changePassphrase, createVault, decryptContent, encryptContent, KDF_ITERATIONS, unlockVault, WrongSecretError } from "./crypto";

const ME = "user-1";
const PASSPHRASE = "una frase larga y mía ñ";
const place = { userId: ME, table: "notes", rowId: "row-1" } as const;

let vault: Awaited<ReturnType<typeof createVault>>;
beforeAll(async () => {
  vault = await createVault(ME, PASSPHRASE);
});

describe("vault", () => {
  it("opens with the passphrase or the recovery code, however it is typed", async () => {
    const sealed = await encryptContent(vault.key, { text: "Hola ❤️" }, place);
    const secrets = [
      { passphrase: PASSPHRASE.normalize("NFD") },
      { recoveryCode: vault.recoveryCode.toLowerCase().replaceAll("-", " ") },
    ];
    for (const secret of secrets) {
      const key = await unlockVault(vault.record, ME, secret);
      expect(await decryptContent(key, sealed, place)).toEqual({ text: "Hola ❤️" });
    }
  });

  it("stays closed to anything else", async () => {
    await expect(unlockVault(vault.record, ME, { passphrase: "otra frase larga" })).rejects.toThrow(WrongSecretError);
    await expect(unlockVault(vault.record, ME, { recoveryCode: "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA" })).rejects.toThrow(WrongSecretError);
    await expect(unlockVault(vault.record, "user-2", { passphrase: PASSPHRASE })).rejects.toThrow(WrongSecretError);
  });

  it("stores nothing readable, and the key cannot leave the browser", async () => {
    const stored = JSON.stringify(vault.record) + (await encryptContent(vault.key, "secreto", place));
    for (const text of [PASSPHRASE, vault.recoveryCode, vault.recoveryCode.replaceAll("-", ""), "secreto"]) {
      expect(stored).not.toContain(text);
    }
    expect(vault.record.kdf_iterations).toBe(KDF_ITERATIONS);
    await expect(crypto.subtle.exportKey("raw", vault.key)).rejects.toThrow();
  });

  it("changes the passphrase and keeps the content and the recovery code", async () => {
    const sealed = await encryptContent(vault.key, "sigue aquí", place);
    const { key_by_passphrase } = await changePassphrase(vault.record, ME, { recoveryCode: vault.recoveryCode }, "mi frase nueva 2027");
    const updated = { ...vault.record, key_by_passphrase };
    await expect(unlockVault(updated, ME, { passphrase: PASSPHRASE })).rejects.toThrow(WrongSecretError);
    await unlockVault(updated, ME, { recoveryCode: vault.recoveryCode });
    const key = await unlockVault(updated, ME, { passphrase: "mi frase nueva 2027" });
    expect(await decryptContent(key, sealed, place)).toBe("sigue aquí");
  });
});

describe("encrypted content", () => {
  it("cannot be altered or moved to another row", async () => {
    const sealed = await encryptContent(vault.key, "dato", place);
    await expect(decryptContent(vault.key, sealed, { ...place, rowId: "row-2" })).rejects.toThrow();
    const flipped = sealed.slice(0, 25) + (sealed[25] === "A" ? "B" : "A") + sealed.slice(26);
    await expect(decryptContent(vault.key, flipped, place)).rejects.toThrow();
  });

  it("looks different every time and matches the format the database requires", async () => {
    const [a, b] = await Promise.all([encryptContent(vault.key, "x", place), encryptContent(vault.key, "x", place)]);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
  });
});

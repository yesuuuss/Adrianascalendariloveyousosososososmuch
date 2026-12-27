/**
 * End-to-end encryption for private content. Runs only in the browser, on the
 * Web Crypto API. docs/ENCRYPTION.md explains the design and its limits.
 */

export const KDF_ITERATIONS = 600_000;
export const MIN_PASSPHRASE_LENGTH = 12;

/** Safe to store on the server: useless without the passphrase or the code. */
export type VaultRecord = {
  kdf_salt: string;
  kdf_iterations: number;
  key_by_passphrase: string;
  key_by_recovery_code: string;
};

export class WrongSecretError extends Error {}

type Bytes = Uint8Array<ArrayBuffer>;
const encoder = new TextEncoder();
const randomBytes = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length));

function toBase64Url(bytes: Bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(text: string): Bytes {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

const importKey = (raw: Bytes) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

/** `context` ties the result to one place: moved elsewhere, it won't open. */
async function seal(key: CryptoKey, bytes: Bytes, context: string) {
  const iv = randomBytes(12);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(context) }, key, bytes);
  return `v1.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(sealed))}`;
}

async function open(key: CryptoKey, sealed: string, context: string): Promise<Bytes> {
  const [version, iv, data] = sealed.split(".");
  if (version !== "v1" || !iv || !data) throw new Error("Unknown encryption format");
  const opened = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(iv), additionalData: encoder.encode(context) },
    key,
    fromBase64Url(data),
  );
  return new Uint8Array(opened);
}

async function deriveKey(secret: string, salt: string, iterations: number) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: fromBase64Url(salt), iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// 32 symbols without 0, 1, I and O, so each random byte maps evenly.
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** 24 symbols, 120 random bits: "ABCD-EFGH-..." */
function createRecoveryCode() {
  const symbols = Array.from(randomBytes(24), (byte) => CODE_ALPHABET[byte & 31]).join("");
  return symbols.match(/.{4}/g)!.join("-");
}

const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const keyContext = (userId: string, kind: "passphrase" | "recovery") => `vault-key:${kind}:${userId}`;

export async function createVault(userId: string, passphrase: string) {
  const contentKey = randomBytes(32);
  const salt = toBase64Url(randomBytes(16));
  const recoveryCode = createRecoveryCode();
  const [byPassphrase, byCode] = await Promise.all([
    deriveKey(passphrase, salt, KDF_ITERATIONS),
    deriveKey(cleanCode(recoveryCode), salt, KDF_ITERATIONS),
  ]);
  const record: VaultRecord = {
    kdf_salt: salt,
    kdf_iterations: KDF_ITERATIONS,
    key_by_passphrase: await seal(byPassphrase, contentKey, keyContext(userId, "passphrase")),
    key_by_recovery_code: await seal(byCode, contentKey, keyContext(userId, "recovery")),
  };
  return { record, recoveryCode, key: await importKey(contentKey) };
}

export type VaultSecret = { passphrase: string } | { recoveryCode: string };

async function openContentKey(record: VaultRecord, userId: string, secret: VaultSecret) {
  const [text, sealed, kind] =
    "passphrase" in secret
      ? ([secret.passphrase, record.key_by_passphrase, "passphrase"] as const)
      : ([cleanCode(secret.recoveryCode), record.key_by_recovery_code, "recovery"] as const);
  const key = await deriveKey(text, record.kdf_salt, record.kdf_iterations);
  try {
    return await open(key, sealed, keyContext(userId, kind));
  } catch {
    throw new WrongSecretError();
  }
}

/** The returned key can be used but never read out of the browser. */
export async function unlockVault(record: VaultRecord, userId: string, secret: VaultSecret) {
  return importKey(await openContentKey(record, userId, secret));
}

/** Content stays as it is: only the copy of its key is encrypted again. */
export async function changePassphrase(record: VaultRecord, userId: string, secret: VaultSecret, passphrase: string) {
  const contentKey = await openContentKey(record, userId, secret);
  const byPassphrase = await deriveKey(passphrase, record.kdf_salt, record.kdf_iterations);
  return {
    key_by_passphrase: await seal(byPassphrase, contentKey, keyContext(userId, "passphrase")),
    key: await importKey(contentKey),
  };
}

/** Where a piece of content lives. Encrypting and decrypting must agree. */
export type ContentLocation = { userId: string; table: "notes" | "menstrual_records"; rowId: string };
const contentContext = ({ userId, table, rowId }: ContentLocation) => `content:${userId}:${table}:${rowId}`;

export const encryptContent = (key: CryptoKey, value: unknown, location: ContentLocation) =>
  seal(key, encoder.encode(JSON.stringify(value)), contentContext(location));

export async function decryptContent<T>(key: CryptoKey, ciphertext: string, location: ContentLocation) {
  return JSON.parse(new TextDecoder().decode(await open(key, ciphertext, contentContext(location)))) as T;
}

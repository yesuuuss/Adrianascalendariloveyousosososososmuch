"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePlanner } from "@/components/shell/planner-provider";
import { browserSupabase } from "@/lib/supabase/browser";
import { changePassphrase, unlockVault, type VaultRecord, type VaultSecret } from "./crypto";
import { forgetKeys, recallKey, rememberKey } from "./key-store";

type Status = "loading" | "failed" | "missing" | "locked" | "open";

type Vault = {
  status: Status;
  /** Encrypts and decrypts private content. Null unless status is "open". */
  key: CryptoKey | null;
  save: (record: VaultRecord, key: CryptoKey) => Promise<void>;
  unlock: (secret: VaultSecret, remember: boolean) => Promise<void>;
  replacePassphrase: (secret: VaultSecret, passphrase: string) => Promise<void>;
  lock: () => Promise<void>;
};

const VaultContext = createContext<Vault | null>(null);

export function useVault() {
  const value = useContext(VaultContext);
  if (!value) throw new Error("useVault needs VaultProvider");
  return value;
}

const COLUMNS = "kdf_salt, kdf_iterations, key_by_passphrase, key_by_recovery_code";

export function VaultProvider({ children }: { children: ReactNode }) {
  const { me, isPreview } = usePlanner();
  const [record, setRecord] = useState<VaultRecord | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [loaded, setLoaded] = useState<"no" | "yes" | "failed">(isPreview ? "yes" : "no");

  useEffect(() => {
    if (isPreview) return;
    let current = true;
    (async () => {
      const [stored, remembered] = await Promise.all([
        browserSupabase().from("vaults").select(COLUMNS).maybeSingle<VaultRecord>(),
        recallKey(me.id).catch(() => undefined),
      ]);
      if (!current) return;
      setRecord(stored.data);
      setKey(stored.data && remembered ? remembered : null);
      setLoaded(stored.error ? "failed" : "yes");
    })();
    return () => {
      current = false;
    };
  }, [isPreview, me.id]);

  const requireRecord = () => {
    if (!record) throw new Error("There is no vault yet");
    return record;
  };

  const value: Vault = {
    status: loaded === "no" ? "loading" : loaded === "failed" ? "failed" : !record ? "missing" : key ? "open" : "locked",
    key,
    async save(newRecord, newKey) {
      // insert, never upsert: replacing a vault would lose what it protects.
      const { error } = await browserSupabase().from("vaults").insert({ user_id: me.id, ...newRecord });
      if (error) throw error;
      setRecord(newRecord);
      setKey(newKey);
    },
    async unlock(secret, remember) {
      const opened = await unlockVault(requireRecord(), me.id, secret);
      if (remember) await rememberKey(me.id, opened).catch(() => undefined);
      setKey(opened);
    },
    async replacePassphrase(secret, passphrase) {
      const { key_by_passphrase, key: opened } = await changePassphrase(requireRecord(), me.id, secret, passphrase);
      const { data, error } = await browserSupabase().from("vaults").update({ key_by_passphrase }).eq("user_id", me.id).select("user_id");
      if (error || data.length !== 1) throw error ?? new Error("The vault was not updated");
      setRecord({ ...requireRecord(), key_by_passphrase });
      setKey(opened);
    },
    async lock() {
      await forgetKeys().catch(() => undefined);
      setKey(null);
    },
  };

  return <VaultContext value={value}>{children}</VaultContext>;
}

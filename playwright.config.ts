import { defineConfig } from "@playwright/test";
import { JOBS_SECRET, PUSH_KEYS } from "./tests/e2e/keys";

const APP = "http://localhost:3100";
const DATABASE = "http://127.0.0.1:54399";
const lite = "npx lite --no-telemetry";
const config = "--config tests/e2e/supabase/config.toml";

/** Builds the app against a new local Supabase and uses it in a real browser. */
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  reporter: "list",
  use: { baseURL: APP, channel: "chrome", timezoneId: "America/Guatemala", locale: "es-GT", trace: "retain-on-failure" },
  webServer: [
    {
      command: `rm -rf tests/e2e/.tmp && mkdir -p tests/e2e/.tmp supabase/.temp && ${lite} migration up ${config} && ${lite} start --no-admin ${config} > tests/e2e/.tmp/server.log 2>&1`,
      port: 54399,
      timeout: 60_000,
    },
    {
      command: "npx next build && npx next start -p 3100",
      url: `${APP}/sign-in`,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: DATABASE,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local-development-key",
        SUPABASE_SECRET_KEY: "sb_secret_local-development-key",
        JOBS_SECRET,
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: PUSH_KEYS.publicKey,
        VAPID_PRIVATE_KEY: PUSH_KEYS.privateKey,
        VAPID_SUBJECT: "mailto:test@example.com",
      },
    },
  ],
});

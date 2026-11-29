import { defineTask } from "nitro/task";
import { useNitroApp } from "nitro/app";

/**
 * Runs every minute from the Cloudflare cron trigger (see vite.config.ts) so scheduled mails
 * go out even when nobody has the website open. It calls the same public endpoint a cron-job.org
 * ping would, from inside the Worker (no outside service needed).
 *
 * The address is used for links and pictures in the emails. It comes from SITE_URL / VITE_SITE_URL
 * and falls back to the workers.dev address of this site. Set SITE_URL if you use a custom domain.
 */
export default defineTask({
  meta: { name: "mail:run", description: "Send scheduled emails that are due" },
  async run({ context }) {
    const env = (context as any)?.cloudflare?.env || {};
    // Make Worker variables visible to server code exactly as in a normal request.
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === "string" && typeof process !== "undefined" && process.env && process.env[k] === undefined) process.env[k] = v;
    }
    // @ts-ignore - VITE_* values are replaced at build time
    const baked: string = import.meta.env.VITE_SITE_URL || "";
    const raw = [env.SITE_URL, env.VITE_SITE_URL, baked].map((v) => String(v || "").trim()).find((v) => /^https?:\/\//i.test(v) && !v.includes("your-site.example.com")) || "https://jobportalfree.sathwikkatla.workers.dev";
    const origin = new URL(raw).origin;
    const res = await useNitroApp().fetch(new Request(`${origin}/api/public/run-mail-schedule`, { headers: { "x-scheduler": "cloudflare-cron" } }));
    return { result: `${res.status}` };
  },
});

import { getSetting, putSetting } from "@/lib/credential-mailer.server";

export const VERIFY_LOG_KEY = "verify_mail_log";
export type VerifyStatus = "sent" | "failed" | "no_link" | "not_configured" | "db_error";
export type VerifyLogEntry = { at: string; email: string; status: VerifyStatus; detail: string };

/** Keeps the last 200 verification-email attempts so the admin can see what happened to each one. */
export async function logVerify(db: any, entry: Omit<VerifyLogEntry, "at">) {
  try {
    const list = await getSetting<VerifyLogEntry[]>(db, VERIFY_LOG_KEY, []);
    list.unshift({ at: new Date().toISOString(), ...entry, detail: entry.detail.slice(0, 400) });
    await putSetting(db, VERIFY_LOG_KEY, list.slice(0, 200));
  } catch { /* logging must never block the mail */ }
}

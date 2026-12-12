import { supabase } from "@/lib/db-client";

export type ChatMessage = { id: number; name: string; email: string; body: string; at: string };
export type ChatCreds = { slug: string; password: string; email: string; name: string };

const STATUS_TEXT: Record<string, string> = {
  not_available: "Private chat is not available yet.",
  bad_email: "Enter a valid email address.",
  locked: "Too many wrong passwords. Please wait 10 minutes and try again.",
  not_found: "This chat link is not valid. Ask the sender for a new one.",
  wrong_password: "That password is not correct.",
  not_allowed: "This chat was not shared with that email address.",
  bad_message: "Write a message first (up to 2000 characters).",
  slow_down: "You are sending messages too fast. Wait a moment.",
};
export const statusText = (s: string) => STATUS_TEXT[s] || "Something went wrong. Please try again.";

const CREATE_ERRORS: Record<string, string> = {
  sign_in: "Please sign in first.", not_available: "Private chat is not available yet.", bad_title: "Give the chat a name (up to 80 characters).",
  bad_password: "The password must be 6 to 72 characters.", too_many: "You already have 50 chats. Delete one first.",
};
export function createErrorText(message: string) {
  const hit = Object.keys(CREATE_ERRORS).find((k) => message.includes(k));
  if (hit) return CREATE_ERRORS[hit];
  if (/could not find the function|schema cache|does not exist|PGRST202|42883|crypt|gen_salt/i.test(message))
    return "The chat database script has not been run yet. In Supabase → SQL Editor, run database/upgrade-private-chat.sql once, then try again.";
  if (/permission denied|42501|row-level security/i.test(message)) return "You do not have permission. Sign in again and try once more.";
  return `Could not create the chat${message ? ` (${message.slice(0, 160)})` : ""}. Please try again.`;
}
/** Optional own short domain: set VITE_CHAT_BASE_URL (for example https://chat.yourdomain.com) and links use it. */
const customBase = () => ((import.meta as any).env?.VITE_CHAT_BASE_URL || "").toString().trim().replace(/\/+$/, "");
export const chatLink = (slug: string, origin = customBase() || (typeof window !== "undefined" ? window.location.origin : "")) => `${origin}/c/${slug}`;
export const shortLinkText = (url: string) => url.replace(/^https?:\/\//, "");
export function parseEmails(text: string) {
  return Array.from(new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))));
}

const rpc = (fn: string, args: object) => (supabase as any).rpc(fn, args);
export async function createChat(title: string, password: string, allowed: string[]): Promise<string> {
  const { data, error } = await rpc("chat_create", { p_title: title, p_password: password, p_allowed: allowed });
  if (error) throw new Error(createErrorText(error.message || ""));
  return data as string;
}
export async function openChat(c: Pick<ChatCreds, "slug" | "password" | "email">): Promise<{ status: string; title?: string }> {
  const { data, error } = await rpc("chat_open", { p_slug: c.slug, p_password: c.password, p_email: c.email });
  if (error) return { status: "error" };
  return data;
}
export async function fetchMessages(c: ChatCreds, after: number): Promise<{ status: string; messages?: ChatMessage[] }> {
  const { data, error } = await rpc("chat_messages", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_after: after });
  if (error) return { status: "error" };
  return data;
}
export async function sendMessage(c: ChatCreds, body: string): Promise<string> {
  const { data, error } = await rpc("chat_send", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_name: c.name, p_body: body });
  return error ? "error" : (data?.status as string);
}

import { supabase } from "@/lib/db-client";

export type ChatMessage = { id: number; name: string; email: string; body: string; at: string };
export type ChatCreds = { slug: string; password: string; email: string; name: string };

const STATUS_TEXT: Record<string, string> = {
  not_available: "Private chat is not switched on yet — the site owner still needs to publish it (Admin → Feature releases → Private chat).",
  bad_email: "Enter a valid email address.",
  locked: "Too many wrong passwords. Please wait 10 minutes and try again.",
  not_found: "This chat link is not valid. Ask the sender for a new one.",
  wrong_password: "That email or password is not correct.",
  not_allowed: "This chat was not shared with that email address.",
  removed: "You were removed from this chat.", wrong_chat_password: "The chat password from the sender is not correct.",
  already_joined: "This email already has a login for this chat. Use “Sign in” instead.", bad_password: "Your own password must be 6 to 72 characters.",
  bad_name: "Enter your name.", full: "This chat is full.",
  bad_message: "Write a message first (up to 2000 characters).",
  slow_down: "You are sending messages too fast. Wait a moment.",
};
export const statusText = (s: string) => STATUS_TEXT[s] || "Something went wrong. Please try again.";

const CREATE_ERRORS: Record<string, string> = {
  sign_in: "Please sign in first.", not_available: "Private chat is not available yet.", bad_title: "Give the chat a name (up to 80 characters).",
  bad_password: "The password must be 6 to 72 characters.", too_many: "You already have 50 chats. Delete one first.",
  bad_name: "The chat name must be 3 to 30 characters: small letters, numbers and dashes only (for example priya-interview).",
  name_taken: "That chat name is already used. Pick another one.", bad_members: "Add between 1 and 20 people.", bad_email: "One of the email addresses is not valid.",
  not_allowed: "Only the person who made this chat can change it.",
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
export type Member = { email: string; password: string };
/** The chat name becomes the link, so it must be unique and URL-safe. */
export const cleanChatName = (v: string) => v.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+/, "").replace(/-{2,}/g, "-").slice(0, 30);
export const isValidChatName = (v: string) => /^[a-z0-9][a-z0-9-]{2,29}$/.test(v);
export async function createChat(name: string, password: string, allowed: string[]): Promise<string> {
  const { data, error } = await rpc("chat_create", { p_name: name, p_password: password, p_allowed: allowed });
  if (error) throw new Error(createErrorText(error.message || ""));
  return data as string;
}
export async function getMembers(slug: string): Promise<string[]> { const { data } = await rpc("chat_members", { p_slug: slug }); return Array.isArray(data) ? data : []; }
export async function setMember(slug: string, email: string, password: string) {
  const { error } = await rpc("chat_set_member", { p_slug: slug, p_email: email, p_password: password });
  if (error) throw new Error(createErrorText(error.message || ""));
}
export async function removeMember(slug: string, email: string) { const { error } = await rpc("chat_remove_member", { p_slug: slug, p_email: email }); if (error) throw new Error("Could not remove that person."); }
export type AdminPerson = { email: string; name: string | null; seconds: number; first_seen: string | null; last_seen: string | null; joined: boolean };
export type AdminChat = { slug: string; created_at: string; creator_email: string | null; creator_name: string | null; people: AdminPerson[]; removed: string[]; messages: number; last_message_at: string | null };
export async function adminListChats(): Promise<AdminChat[]> { const { data, error } = await rpc("chat_admin_list", {}); if (error) throw new Error(createErrorText(error.message || "")); return data || []; }
/** "2h 05m", "14m", "35s" */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
/** New person creates their own login for the chat. */
export async function joinChat(c: { slug: string; chatPassword: string; email: string; name: string; ownPassword: string }): Promise<string> {
  const { data, error } = await rpc("chat_join", { p_slug: c.slug, p_chat_password: c.chatPassword, p_email: c.email, p_name: c.name, p_own_password: c.ownPassword });
  return error ? "error" : (data?.status as string);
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

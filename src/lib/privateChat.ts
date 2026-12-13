import { supabase } from "@/lib/db-client";

export type ChatAttachment = { file_id?: string; name?: string; mime?: string; size?: number; url?: string };
export type ChatKind = "text" | "image" | "file" | "gif";
export type ChatMessage = {
  id: number; name: string; email: string; body: string; at: string;
  kind?: ChatKind; attachment?: ChatAttachment | null; reply_to?: number | null; reactions?: Record<string, string[]>; deleted?: boolean;
};
export type ChatPerson = { email: string; name: string };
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
  slow_down: "You are sending too fast. Wait a moment.",
  bad_file_type: "Only images (JPG, PNG, WebP, GIF) and PDF files can be sent.", file_too_big: "That file is too big. Images are shrunk automatically; PDFs and GIFs can be up to 2.5 MB.",
  bad_file: "That file could not be read.", chat_files_full: "This chat has used up its file space.", bad_attachment: "That attachment could not be sent.",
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
export type AdminPerson = { email: string; name: string | null; seconds: number; first_seen: string | null; last_seen: string | null; joined: boolean; joined_at?: string | null; is_creator?: boolean };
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
export type FetchResult = { status: string; messages?: ChatMessage[]; changed?: ChatMessage[]; online?: ChatPerson[]; typing?: string[]; now?: string };
export async function fetchMessages(c: ChatCreds, after: number, since: string | null = null): Promise<FetchResult> {
  const { data, error } = await rpc("chat_messages", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_after: after, p_since: since });
  if (error) return { status: "error" };
  return data;
}
export type SendOptions = { kind?: ChatKind; attachment?: ChatAttachment | null; replyTo?: number | null };
export async function sendMessage(c: ChatCreds, body: string, o: SendOptions = {}): Promise<string> {
  const { data, error } = await rpc("chat_send", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_name: c.name, p_body: body, p_kind: o.kind || "text", p_attachment: o.attachment || null, p_reply_to: o.replyTo || null });
  return error ? "error" : (data?.status as string);
}
export async function uploadFile(c: ChatCreds, f: PreparedFile): Promise<{ status: string; file_id?: string }> {
  const { data, error } = await rpc("chat_upload", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_file_name: f.name, p_mime: f.mime, p_data: f.base64 });
  if (error) return { status: "error" };
  return data;
}
const fileCache = new Map<string, Promise<{ status: string; name?: string; mime?: string; data?: string }>>();
/** Downloads one attachment (cached for the session). */
export function getFile(c: ChatCreds, fileId: string) {
  const k = `${c.slug}:${fileId}`;
  if (!fileCache.has(k)) fileCache.set(k, rpc("chat_file", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_file_id: fileId }).then(({ data, error }: any) => (error ? { status: "error" } : data)));
  return fileCache.get(k)!;
}
export async function reactTo(c: ChatCreds, msg: number, emoji: string): Promise<string> {
  const { data, error } = await rpc("chat_react", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_msg: msg, p_emoji: emoji });
  return error ? "error" : data?.status;
}
export async function deleteMessage(c: ChatCreds, msg: number): Promise<string> {
  const { data, error } = await rpc("chat_delete", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_msg: msg });
  return error ? "error" : data?.status;
}
export async function sendTyping(c: ChatCreds) { await rpc("chat_typing", { p_slug: c.slug, p_password: c.password, p_email: c.email }); }

// ---- Admin live view ----
export type LiveEvent = { at: string; type: "created" | "joined" | "message"; slug: string; who: string | null; email: string | null; detail: string | null };
export type LiveChat = { slug: string; created_at: string; online: { email: string; name: string; last_seen: string }[]; messages_24h: number; last_message_at: string | null };
export type LiveData = { now: string; chats: LiveChat[]; events: LiveEvent[] };
export async function adminLive(): Promise<LiveData> { const { data, error } = await rpc("chat_admin_live", {}); if (error) throw new Error(createErrorText(error.message || "")); return data; }
export async function adminWatch(slug: string, after: number, since: string | null): Promise<FetchResult> {
  const { data, error } = await rpc("chat_admin_messages", { p_slug: slug, p_after: after, p_since: since });
  if (error) return { status: "error" };
  return data;
}
export async function adminGetFile(fileId: string) {
  const { data, error } = await rpc("chat_admin_file", { p_file_id: fileId });
  return error ? { status: "error" } : (data as { status: string; name?: string; mime?: string; data?: string });
}

// ---- Attachments ----
export const MAX_FILE_BYTES = 2_500_000;
export const MAX_ATTACHMENTS = 4;
export type PreparedFile = { name: string; mime: string; base64: string; size: number; previewUrl: string };
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
/** Returns an error text, or "" when the file may be sent. Images other than GIF are shrunk before upload, so only GIFs and PDFs are limited by size. */
export function checkAttachment(mime: string, size: number): string {
  if (!OK_TYPES.includes(mime)) return statusText("bad_file_type");
  if ((mime === "application/pdf" || mime === "image/gif") && size > MAX_FILE_BYTES) return statusText("file_too_big");
  if (size > 25_000_000) return statusText("file_too_big");
  return "";
}
export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
/** Only https links on GIPHY's own servers are accepted for GIFs. */
export const isAllowedGif = (u: string) => /^https:\/\/(media[0-9]*|i)\.giphy\.com\/[A-Za-z0-9_./%-]+$/.test(u);
/** Adds fresh data from the server to the list: new messages are appended, changed ones replace the old copy. */
export function mergeMessages(list: ChatMessage[], fresh: ChatMessage[] = [], changed: ChatMessage[] = []): ChatMessage[] {
  if (!fresh.length && !changed.length) return list;
  const byId = new Map(list.map((m) => [m.id, m] as const));
  for (const m of [...changed, ...fresh]) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}
/** Splits text into plain parts and safe http(s) links. */
export function linkify(text: string): { text: string; href?: string }[] {
  const out: { text: string; href?: string }[] = [];
  const re = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) { if (m.index > last) out.push({ text: text.slice(last, m.index) }); out.push({ text: m[0], href: m[0] }); last = m.index + m[0].length; }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
const blobToBase64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(new Error("read")); r.readAsDataURL(b); });
async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const max = 1600, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
  const ctx = cv.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  return await new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("shrink"))), "image/jpeg", 0.82));
}
/** Checks a picked/pasted/dropped file and turns it into something that can be uploaded. */
export async function prepareFile(file: File): Promise<PreparedFile> {
  const mime = file.type || "";
  const bad = checkAttachment(mime, file.size);
  if (bad) throw new Error(bad);
  let blob: Blob = file, outMime = mime, name = file.name || (mime === "application/pdf" ? "document.pdf" : "image");
  if (mime.startsWith("image/") && mime !== "image/gif") { blob = await shrinkImage(file); outMime = "image/jpeg"; name = name.replace(/\.[a-z0-9]+$/i, "") + ".jpg"; }
  if (blob.size > MAX_FILE_BYTES) throw new Error(statusText("file_too_big"));
  return { name, mime: outMime, size: blob.size, base64: await blobToBase64(blob), previewUrl: outMime.startsWith("image/") ? URL.createObjectURL(blob) : "" };
}
export async function fileToUrl(mime: string, base64: string) {
  const bin = atob(base64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([arr], { type: mime }));
}
/** Plain-text copy of a conversation, for the "Save chat" button. */
export function exportText(title: string, list: ChatMessage[]) {
  const what = (m: ChatMessage) => (m.deleted ? "(message deleted)" : m.kind === "image" ? `[image ${m.attachment?.name || ""}] ${m.body}` : m.kind === "file" ? `[PDF ${m.attachment?.name || ""}] ${m.body}` : m.kind === "gif" ? `[GIF] ${m.body}` : m.body);
  return `${title}\n${"=".repeat(title.length)}\n\n` + list.map((m) => `[${new Date(m.at).toLocaleString()}] ${m.name}: ${what(m)}`).join("\n");
}

export type RosterPerson = { email: string; name: string; last_seen: string | null; online: boolean };
export async function fetchPeople(c: ChatCreds): Promise<{ status: string; people?: RosterPerson[]; now?: string }> {
  const { data, error } = await rpc("chat_people", { p_slug: c.slug, p_password: c.password, p_email: c.email });
  return error ? { status: "error" } : data;
}
/** "Online", "Last seen today at 3:45 PM", "Last seen yesterday at 9:10 AM", "Last seen 13 Dec 2026 at 3:45 PM". */
export function lastSeenText(iso: string | null | undefined, online: boolean, now: Date = new Date()): string {
  if (online) return "Online";
  if (!iso) return "Not opened yet";
  const d = new Date(iso);
  const t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return `Last seen today at ${t}`;
  if (d.toDateString() === y.toDateString()) return `Last seen yesterday at ${t}`;
  return `Last seen ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} at ${t}`;
}

import { supabase } from "@/lib/db-client";

export type ChatAttachment = { file_id?: string; name?: string; mime?: string; size?: number; url?: string };
export type ChatKind = "text" | "image" | "file" | "gif";
export type ChatMessage = {
  id: number; name: string; email: string; body: string; at: string;
  kind?: ChatKind; attachment?: ChatAttachment | null; reply_to?: number | null; reactions?: Record<string, string[]>; deleted?: boolean; pinned?: boolean; edited?: boolean;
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
  disabled: "The site admin has turned this off.", not_owner: "Only the person who made this chat can do that.",
  bad_chat_name: "The chat name must be 3 to 30 characters: small letters, numbers and dashes only.", bad_chat_password: "The chat password must be 6 to 72 characters.",
  name_taken: "That chat name is already used. Pick another one.", too_many: "You already have 20 chats made from inside a chat.",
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

// ---- Admin switches for chat features ----
export type ChatOptionKey = "pins" | "edit" | "search" | "mentions" | "auto_lock" | "emoji" | "gifs" | "photos" | "pdfs" | "paste" | "replies" | "reactions" | "delete" | "typing" | "sound" | "people" | "create_channels" | "manage_people" | "home_button" | "save_chat";
export type ChatOptions = Record<ChatOptionKey, boolean> & { lock_minutes: number };
export const LOCK_PRESETS = [1, 2, 3, 5, 10, 15, 30];
export const clampLockMinutes = (n: unknown) => { const v = Math.round(Number(n)); return Number.isFinite(v) ? Math.min(240, Math.max(1, v)) : 3; };
export const CHAT_OPTION_DEFAULTS: ChatOptions = { lock_minutes: 3, pins: true, edit: true, search: true, mentions: true, auto_lock: true, emoji: true, gifs: true, photos: true, pdfs: true, paste: true, replies: true, reactions: true, delete: true, typing: true, sound: true, people: true, create_channels: true, manage_people: true, home_button: true, save_chat: true };
/** Groups shown in Admin → Private Chats → Controls. `server` switches are also enforced by the database, not only hidden. */
export const CHAT_OPTION_GROUPS: { title: string; items: { key: ChatOptionKey; label: string; hint: string; server?: boolean }[] }[] = [
  { title: "Security", items: [
    { key: "auto_lock", label: "Auto-lock when idle", hint: "After a few minutes without activity the chat hides itself and asks for the password again. Set the time below." },
  ] },
  { title: "Sending", items: [
    { key: "emoji", label: "Emoji picker", hint: "The smiley button." },
    { key: "gifs", label: "GIFs", hint: "GIF search and GIF files.", server: true },
    { key: "photos", label: "Photos / images", hint: "Attach, paste or drag in images.", server: true },
    { key: "pdfs", label: "PDF files", hint: "Attach PDF documents.", server: true },
    { key: "paste", label: "Paste and drag & drop", hint: "Pasting images and dropping files into the chat." },
  ] },
  { title: "Messages", items: [
    { key: "replies", label: "Replies", hint: "Reply to a specific message.", server: true },
    { key: "reactions", label: "Reactions", hint: "Emoji reactions on messages.", server: true },
    { key: "delete", label: "Delete own messages", hint: "People can delete what they sent.", server: true },
    { key: "typing", label: "“is typing…” line", hint: "Shows when someone is typing." },
    { key: "sound", label: "New message sound", hint: "The sound toggle and beep." },
    { key: "save_chat", label: "Save chat button", hint: "Download the conversation as a text file." },
    { key: "edit", label: "Edit own messages", hint: "Fix a typo in a text message for up to 24 hours. Shows “edited”.", server: true },
    { key: "pins", label: "Pinned message", hint: "The chat owner can pin one message to the top.", server: true },
    { key: "search", label: "Search in chat", hint: "A search box that filters the messages." },
    { key: "mentions", label: "@mentions highlight", hint: "Highlights @name in messages, and brighter when it is you." },
  ] },
  { title: "People and channels", items: [
    { key: "people", label: "People list and last seen", hint: "Tap the chat name to see who is online and last seen." },
    { key: "create_channels", label: "People can create new channels", hint: "A “New channel” button inside the chat.", server: true },
    { key: "manage_people", label: "Chat owners can add / remove people", hint: "Owner tools inside the chat, and changing the chat password.", server: true },
    { key: "home_button", label: "Chat home button", hint: "A Home button that opens the chat home page, where people see their channels." },
  ] },
];
export async function loadChatOptions(): Promise<ChatOptions> {
  try {
    const { data } = await supabase.from("site_settings").select("value").eq("key", "chat_options").maybeSingle();
    const v = { ...CHAT_OPTION_DEFAULTS, ...((data?.value as Partial<ChatOptions>) || {}) };
    return { ...v, lock_minutes: clampLockMinutes(v.lock_minutes) };
  } catch { return CHAT_OPTION_DEFAULTS; }
}
export async function saveChatOption(key: ChatOptionKey | "lock_minutes", value: boolean | number): Promise<ChatOptions> {
  const cur = await loadChatOptions();
  const next = { ...cur, [key]: key === "lock_minutes" ? clampLockMinutes(value) : value };
  const { error } = await supabase.from("site_settings").upsert({ key: "chat_options", value: next as never, updated_at: new Date().toISOString() });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent("jpf:chat-options-changed"));
  return next;
}
import { useEffect, useState } from "react";
export function useChatOptions(): ChatOptions {
  const [o, setO] = useState<ChatOptions>(CHAT_OPTION_DEFAULTS);
  useEffect(() => {
    let live = true; const run = () => loadChatOptions().then((v) => live && setO(v));
    run(); window.addEventListener("jpf:chat-options-changed", run);
    return () => { live = false; window.removeEventListener("jpf:chat-options-changed", run); };
  }, []);
  return o;
}

// ---- Channels and owner tools used from inside a chat ----
/** Remembers a login on this device so the chat opens straight away next time. */
export function rememberChatLogin(c: ChatCreds) {
  try { sessionStorage.setItem(`private-chat-${c.slug}`, JSON.stringify(c)); localStorage.setItem(`private-chat-me-${c.slug}`, JSON.stringify({ email: c.email, name: c.name })); } catch { /* storage unavailable */ }
}
export async function createChatFrom(c: ChatCreds, name: string, password: string, allowed: string[]): Promise<{ status: string; slug?: string }> {
  const { data, error } = await rpc("chat_create_from", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_new_name: name, p_new_password: password, p_allowed: allowed });
  return error ? { status: "error" } : data;
}
export type OwnerInfo = { status: string; owner?: boolean; members?: { email: string; name: string | null }[] };
export async function ownerInfo(c: ChatCreds): Promise<OwnerInfo> {
  const { data, error } = await rpc("chat_owner_info", { p_slug: c.slug, p_password: c.password, p_email: c.email });
  return error ? { status: "error" } : data;
}
export async function ownerAdd(c: ChatCreds, email: string, name: string, password: string): Promise<string> {
  const { data, error } = await rpc("chat_owner_add", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_new_email: email, p_new_name: name, p_new_password: password });
  return error ? "error" : data?.status;
}
export async function ownerRemove(c: ChatCreds, target: string): Promise<string> {
  const { data, error } = await rpc("chat_owner_remove", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_target: target });
  return error ? "error" : data?.status;
}
export async function ownerSetPassword(c: ChatCreds, pw: string): Promise<string> {
  const { data, error } = await rpc("chat_owner_password", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_new_password: pw });
  return error ? "error" : data?.status;
}

export async function pinMessage(c: ChatCreds, msg: number, pin: boolean): Promise<string> {
  const { data, error } = await rpc("chat_pin", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_msg: msg, p_pin: pin });
  return error ? "error" : data?.status;
}
export async function editMessage(c: ChatCreds, msg: number, body: string): Promise<string> {
  const { data, error } = await rpc("chat_edit", { p_slug: c.slug, p_password: c.password, p_email: c.email, p_msg: msg, p_body: body });
  return error ? "error" : data?.status;
}

// ---- Channels remembered on this device (for the chat home page) ----
export type DeviceChannel = { slug: string; email: string; name: string };
export function listMyChannels(): DeviceChannel[] {
  const out: DeviceChannel[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (!k.startsWith("private-chat-me-")) continue;
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      if (v?.email) out.push({ slug: k.slice("private-chat-me-".length), email: String(v.email), name: String(v.name || "") });
    }
  } catch { /* storage unavailable */ }
  return out.sort((a, b) => a.slug.localeCompare(b.slug));
}
export function forgetChannel(slug: string) { try { localStorage.removeItem(`private-chat-me-${slug}`); sessionStorage.removeItem(`private-chat-${slug}`); } catch { /* ignore */ } }
/** Pulls a chat name out of a pasted link or plain name. */
export function slugFromInput(v: string): string {
  const m = v.trim().match(/\/c\/([a-z0-9-]{3,30})/i);
  return cleanChatName((m ? m[1] : v.trim().replace(/^https?:\/\//i, "").split("/").pop() || "").toLowerCase());
}
/** True when the chat has been idle longer than the allowed minutes. */
export const isIdleTooLong = (lastActive: number, now: number, minutes: number) => minutes > 0 && now - lastActive >= minutes * 60_000;
/** Splits text into plain parts and @mentions. `mine` is true when the mention is for the reader (first name match). */
export function splitMentions(text: string, myName: string): { text: string; mention?: boolean; mine?: boolean }[] {
  const first = (myName || "").trim().split(/\s+/)[0]?.toLowerCase();
  const out: { text: string; mention?: boolean; mine?: boolean }[] = [];
  const re = /@[\p{L}\p{N}_.-]{2,30}/gu; let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], mention: true, mine: !!first && m[0].slice(1).toLowerCase() === first }); last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

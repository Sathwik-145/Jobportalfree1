import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";

/** Colour choices for banners and headlines. "default" keeps each item's original look. */
export const BANNER_COLORS: { id: string; name: string; bg: string; fg: string }[] = [
  { id: "default", name: "Default", bg: "", fg: "" },
  { id: "violet", name: "Violet", bg: "linear-gradient(90deg,#7c3aed,#4f46e5,#c026d3)", fg: "#fff" },
  { id: "blue", name: "Blue", bg: "linear-gradient(90deg,#2563eb,#0ea5e9)", fg: "#fff" },
  { id: "green", name: "Green", bg: "linear-gradient(90deg,#059669,#10b981)", fg: "#fff" },
  { id: "red", name: "Red", bg: "linear-gradient(90deg,#dc2626,#f43f5e)", fg: "#fff" },
  { id: "orange", name: "Orange", bg: "linear-gradient(90deg,#ea580c,#f59e0b)", fg: "#fff" },
  { id: "pink", name: "Pink", bg: "linear-gradient(90deg,#db2777,#f472b6)", fg: "#fff" },
  { id: "teal", name: "Teal", bg: "linear-gradient(90deg,#0d9488,#06b6d4)", fg: "#fff" },
  { id: "gold", name: "Gold", bg: "linear-gradient(90deg,#f59e0b,#fde047)", fg: "#1f2937" },
  { id: "dark", name: "Dark", bg: "linear-gradient(90deg,#0f172a,#334155)", fg: "#fff" },
];

export type BannerStyle = { color?: string; hidden?: boolean };
export type BannerStyles = Record<string, BannerStyle>;

const HEX = /^#[0-9a-f]{6}$/i;
/** Readable text colour for a custom hex background. */
function contrast(hex: string) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1f2937" : "#fff";
}
/** Returns inline CSS for a colour id or a custom #hex, or null for the default look. */
export function colorStyle(color?: string): { background: string; color: string } | null {
  if (!color || color === "default") return null;
  if (HEX.test(color)) return { background: color, color: contrast(color) };
  const c = BANNER_COLORS.find((x) => x.id === color);
  return c && c.bg ? { background: c.bg, color: c.fg } : null;
}
export const isValidColor = (c: string) => c === "default" || HEX.test(c) || BANNER_COLORS.some((x) => x.id === c);

const KEY = "banner_styles";
const EVT = "jpf:banner-styles-changed";
export async function loadBannerStyles(): Promise<BannerStyles> {
  const { data } = await supabase.from("site_settings").select("value").eq("key", KEY).maybeSingle();
  const v = (data?.value as BannerStyles | null) || {};
  return v && typeof v === "object" ? v : {};
}
export async function saveBannerStyle(id: string, patch: BannerStyle) {
  const all = await loadBannerStyles();
  if (patch.color !== undefined && !isValidColor(patch.color)) throw new Error("Unknown colour");
  const next = { ...all, [id]: { ...all[id], ...patch } };
  const { error } = await supabase.from("site_settings").upsert({ key: KEY, value: next as never, updated_at: new Date().toISOString() });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent(EVT));
  return next;
}
export function useBannerStyles(): BannerStyles {
  const [s, setS] = useState<BannerStyles>({});
  useEffect(() => {
    let live = true;
    const run = () => loadBannerStyles().then((v) => live && setS(v)).catch(() => {});
    run();
    window.addEventListener(EVT, run);
    return () => { live = false; window.removeEventListener(EVT, run); };
  }, []);
  return s;
}

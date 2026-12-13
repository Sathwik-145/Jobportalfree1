import { Fragment, useEffect, useState } from "react";
import { Download, FileText, Loader2, X, ImageOff } from "lucide-react";
import { fileToUrl, formatBytes, linkify, splitMentions, type ChatAttachment } from "@/lib/privateChat";

export type FileLoader = (fileId: string) => Promise<{ status: string; name?: string; mime?: string; data?: string }>;

/** Message text with safe clickable links, and (optionally) highlighted @mentions. */
export function RichText({ text, me, mentions = false }: { text: string; me?: string; mentions?: boolean }) {
  return <>{linkify(text).map((p, i) => p.href
    ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2 hover:opacity-80">{p.text}</a>
    : mentions
      ? <Fragment key={i}>{splitMentions(p.text, me || "").map((q, j) => q.mention
          ? <span key={j} className={`rounded px-1 font-semibold ${q.mine ? "bg-amber-400/90 text-black" : "bg-white/20"}`}>{q.text}</span>
          : <Fragment key={j}>{q.text}</Fragment>)}</Fragment>
      : <Fragment key={i}>{p.text}</Fragment>)}</>;
}

/** An image attachment: downloads on demand, click to enlarge. */
export function ChatImage({ att, load }: { att: ChatAttachment; load: FileLoader }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState(false);
  useEffect(() => {
    let live = true, made = "";
    if (!att.file_id) return;
    load(att.file_id).then(async (r) => {
      if (!live) return;
      if (r.status !== "ok" || !r.data || !r.mime) return setFailed(true);
      made = await fileToUrl(r.mime, r.data);
      if (live) setUrl(made);
    }).catch(() => live && setFailed(true));
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [att.file_id, load]);
  if (failed) return <div className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-6 text-xs text-muted-foreground"><ImageOff className="h-4 w-4" /> Image unavailable</div>;
  if (!url) return <div className="grid h-40 w-56 place-items-center rounded-xl bg-black/20"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  return (<>
    <button type="button" onClick={() => setBig(true)} className="block overflow-hidden rounded-xl" aria-label={`Open image ${att.name || ""}`}><img src={url} alt={att.name || "Image"} className="max-h-72 max-w-full rounded-xl object-cover" /></button>
    {big && <div className="fixed inset-0 z-[400] grid place-items-center bg-black/90 p-4" onClick={() => setBig(false)} role="dialog" aria-label="Image preview">
      <button type="button" aria-label="Close" className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25" onClick={() => setBig(false)}><X className="h-5 w-5" /></button>
      <img src={url} alt={att.name || "Image"} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      <a href={url} download={att.name || "image.jpg"} onClick={(e) => e.stopPropagation()} className="absolute bottom-5 flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/25"><Download className="h-4 w-4" /> Download</a>
    </div>}
  </>);
}

/** A PDF card: open in a new tab or download. */
export function PdfCard({ att, load }: { att: ChatAttachment; load: FileLoader }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async (mode: "open" | "save") => {
    if (!att.file_id) return;
    setBusy(true); setErr("");
    try {
      const r = await load(att.file_id);
      if (r.status !== "ok" || !r.data) throw new Error("x");
      const url = await fileToUrl("application/pdf", r.data);
      if (mode === "open") window.open(url, "_blank", "noopener"); else { const a = document.createElement("a"); a.href = url; a.download = att.name || "document.pdf"; a.click(); }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { setErr("Could not open this PDF."); }
    setBusy(false);
  };
  return (
    <div className="flex w-64 max-w-full items-center gap-3 rounded-xl bg-black/20 p-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-500/20 text-red-300"><FileText className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{att.name || "document.pdf"}</p><p className="text-[11px] opacity-70">PDF · {formatBytes(att.size || 0)}</p>{err && <p className="text-[11px] text-red-300">{err}</p>}</div>
      <div className="flex shrink-0 flex-col gap-1">
        <button type="button" disabled={busy} onClick={() => go("open")} className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold hover:bg-white/25 disabled:opacity-50">{busy ? "…" : "Open"}</button>
        <button type="button" disabled={busy} onClick={() => go("save")} aria-label="Download PDF" className="rounded-lg bg-white/15 px-2 py-1 hover:bg-white/25 disabled:opacity-50"><Download className="mx-auto h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

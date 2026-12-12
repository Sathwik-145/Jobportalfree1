import { BANNER_COLORS } from "@/lib/bannerStyles";

/** Row of colour swatches plus a custom colour box. */
export default function ColorPicker({ value, onChange }: { value?: string; onChange: (c: string) => void }) {
  const cur = value || "default";
  const custom = /^#[0-9a-f]{6}$/i.test(cur) ? cur : "#7c3aed";
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Colour">
      {BANNER_COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={cur === c.id} title={c.name} onClick={() => onChange(c.id)}
          className={`h-6 w-6 rounded-full border-2 transition ${cur === c.id ? "scale-110 border-foreground" : "border-transparent"} ${c.id === "default" ? "bg-muted text-[9px] font-bold" : ""}`}
          style={c.bg ? { background: c.bg } : undefined}>{c.id === "default" ? "Aa" : ""}</button>
      ))}
      <label className={`relative h-6 w-6 cursor-pointer overflow-hidden rounded-full border-2 ${cur.startsWith("#") ? "border-foreground" : "border-dashed border-muted-foreground"}`} title="Custom colour">
        <input type="color" value={custom} onChange={(e) => onChange(e.target.value)} className="absolute -inset-2 h-10 w-10 cursor-pointer opacity-0" aria-label="Custom colour" />
        <span className="block h-full w-full" style={{ background: cur.startsWith("#") ? cur : "conic-gradient(red,yellow,lime,aqua,blue,magenta,red)" }} />
      </label>
    </div>
  );
}

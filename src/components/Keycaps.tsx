import { keyLabel } from "@/lib/shortcuts";

/** A shortcut's keys drawn as keycaps, with "then" between steps of a sequence. `active` is how many steps are pressed so far. */
export default function Keycaps({ keys, active = 0, float = false }: { keys: string[]; active?: number; float?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={keys.join(" then ")}>
      {keys.map((k, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-[10px] text-muted-foreground">then</span>}
          <kbd className={`keycap ${float ? "keycap-float" : ""}`} style={float ? { animationDelay: `${i * 0.25}s` } : undefined} data-active={i < active}>{keyLabel(k)}</kbd>
        </span>))}
    </span>
  );
}

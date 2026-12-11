import { CheckCircle2 } from "lucide-react";
import { profileStrength, type StrengthInput } from "@/lib/profileStrength";
import { useFeature } from "@/hooks/useFeature";

export default function ProfileStrength({ data }: { data: StrengthInput }) {
  const feat = useFeature("profile-strength");
  if (!feat.on) return null;
  const r = profileStrength(data);
  return (
    <section className="surface mb-6 p-5" aria-label="Profile strength">
      <div className="flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Profile strength {feat.preview && <span className="ml-1 rounded bg-amber-500 px-1 text-[10px] text-black">Preview</span>}</h2><b className="text-primary">{r.score}% · {r.label}</b></div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={r.score} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${r.score}%` }} /></div>
      {r.todo.length ? <ul className="mt-3 space-y-1 text-sm text-muted-foreground">{r.todo.slice(0, 3).map((t) => <li key={t}>• {t}</li>)}</ul>
        : <p className="mt-3 flex items-center gap-1.5 text-sm text-emerald-600"><CheckCircle2 className="h-4 w-4" /> Your profile is complete.</p>}
    </section>
  );
}

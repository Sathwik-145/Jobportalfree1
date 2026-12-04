import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useDirty } from "@/hooks/useDirty";
import { UnsavedChangesPrompt } from "@/components/UnsavedChanges";
import { fetchKey, saveKey } from "@/exam/lib/codexamSettings";
import { renderMail } from "@/exam/lib/mailContent";
import { DEFAULT_RESULT_TEMPLATE, RESULT_SAMPLE_VARS } from "@/exam/lib/mailTemplates";

const VARS: [string, string][] = [
  ["name", "Student name"], ["email", "Student email"], ["examTitle", "Test name"], ["score", "Marks scored"], ["maxScore", "Total marks"],
  ["percentage", "Percentage"], ["status", "Passed / Not passed"], ["sectionBreakdown", "Marks per section"], ["improvements", "Areas to improve"],
];
const FORMAT: [string, string][] = [
  ["**bold**", "Bold"], ["[highlight=info]text[/highlight]", "Highlight one line (info, mint, peach, rose, lavender, sky)"],
  ["[color=success]text[/color]", "Coloured text"], ["[link=https://…]Open[/link]", "Link"], ["[button=https://…]Open report[/button]", "Button"], ["- item", "Bullet list"],
];
const fill = (s: string) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => RESULT_SAMPLE_VARS[k] ?? "");

/** Edits the saved result/report email ("result_template") used by manual, delayed and automatic result mails. */
export default function ResultTemplateEditor() {
  const [t, setT] = useState(DEFAULT_RESULT_TEMPLATE);
  const [ref, setRef] = useState<HTMLTextAreaElement | null>(null);
  useEffect(() => { fetchKey("result_template", DEFAULT_RESULT_TEMPLATE).then((v: any) => setT({ ...DEFAULT_RESULT_TEMPLATE, ...(v || {}) })); }, []);
  const { dirty, snapshot, markSaved, bind } = useDirty(t);
  const save = async (): Promise<boolean> => {
    if (!t.subject.trim() || !t.body.trim()) { toast.error("Subject and message can't be empty"); return false; }
    const snap = snapshot();
    try { await saveKey("result_template", t); markSaved(snap); toast.success("Result email saved"); return true; } catch { toast.error("Could not save"); return false; }
  };
  const insert = (v: string) => {
    const tag = `{{${v}}}`; const a = ref?.selectionStart ?? t.body.length; const b = ref?.selectionEnd ?? a;
    setT({ ...t, body: t.body.slice(0, a) + tag + t.body.slice(b) });
    requestAnimationFrame(() => { ref?.focus(); ref?.setSelectionRange(a + tag.length, a + tag.length); });
  };
  const html = renderMail(t.body, RESULT_SAMPLE_VARS, false).html;
  return (
    <div className="grid gap-5 lg:grid-cols-2" {...bind}>
      <UnsavedChangesPrompt dirty={dirty} onSave={save} />
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2"><b className="text-sm">Report email (automatic and manual)</b>
          <Button size="sm" variant="ghost" onClick={() => setT(DEFAULT_RESULT_TEMPLATE)}>Restore default</Button></div>
        <div><label className="text-xs font-medium text-muted-foreground">Subject</label><Input value={t.subject} onChange={e => setT({ ...t, subject: e.target.value })} /></div>
        <div><label className="text-xs font-medium text-muted-foreground">Message</label>
          <Textarea ref={setRef} rows={14} value={t.body} onChange={e => setT({ ...t, body: e.target.value })} className="font-mono text-[13px]" /></div>
        <div><p className="mb-1.5 text-xs font-medium text-muted-foreground">Click to insert details at the cursor</p>
          <div className="flex flex-wrap gap-1.5">{VARS.map(([v, label]) => <button key={v} type="button" title={label} onClick={() => insert(v)} className="rounded-full border bg-background px-2.5 py-1 text-xs hover:bg-muted">{`{{${v}}}`}</button>)}</div></div>
        <details className="text-xs text-muted-foreground"><summary className="cursor-pointer font-medium text-foreground">Formatting codes</summary>
          <ul className="mt-1 space-y-1">{FORMAT.map(([c, l]) => <li key={l}><code className="rounded bg-muted px-1 py-0.5">{c}</code> — {l}</li>)}</ul></details>
        <Button onClick={() => save()}>{dirty ? "Save result email •" : "Save result email"}</Button>
      </div>
      <div className="space-y-2">
        <b className="text-sm">Live preview (sample student)</b>
        <p className="text-xs text-muted-foreground">Subject: <b className="text-foreground">{fill(t.subject)}</b></p>
        <iframe title="Report email preview" sandbox="" srcDoc={html} className="h-[28rem] w-full rounded-xl border bg-white" />
      </div>
    </div>
  );
}

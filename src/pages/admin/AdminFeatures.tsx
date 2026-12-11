import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { Rocket, Eye, Undo2, Sparkles, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FEATURES, isPublished, loadFlags, setFeaturePublished, subscribeFlags, currentFlags, type FeatureDef } from "@/lib/features";
import PageHeader from "@/components/PageHeader";

export default function AdminFeatures() {
  const [, tick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ f: FeatureDef; publish: boolean } | null>(null);
  useEffect(() => { loadFlags(true); return subscribeFlags(() => tick((n) => n + 1)); }, []);
  const flags = currentFlags();

  const apply = async (f: FeatureDef, publish: boolean) => {
    setBusy(f.id);
    try { await setFeaturePublished(f.id, publish); toast.success(publish ? `${f.name} is now live for everyone` : `${f.name} is switched off — visitors see the previous page`); }
    catch (e: any) { toast.error(e?.message || "Could not change this. Check you are signed in as admin."); }
    setBusy(null); setConfirm(null);
  };
  const newOnes = FEATURES.filter((f) => f.isNew);
  const bulk = async (publish: boolean) => {
    for (const f of newOnes) if (isPublished(f.id, flags) !== publish) await apply(f, publish);
  };
  const card = (f: FeatureDef) => {
    const live = isPublished(f.id, flags);
    return (
      <div key={f.id} className="surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold">{f.name}</h3>
              {f.isNew && <Badge variant="secondary" className="gap-1"><Sparkles className="h-3 w-3" /> New</Badge>}
              <Badge className={live ? "bg-emerald-600 text-white hover:bg-emerald-600" : ""} variant={live ? "default" : "outline"}>{live ? "Live" : "Not published"}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{f.description}</p>
            <p className="mt-2 text-xs text-muted-foreground"><b>Where:</b> {f.where}</p>
            <p className="text-xs text-muted-foreground"><b>When switched off:</b> {f.whenOff}</p>
            {flags?.[f.id]?.at && <p className="text-xs text-muted-foreground">Last changed {new Date(flags[f.id].at!).toLocaleString()}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {f.testPath && <Link to={f.testPath}><Button variant="outline" size="sm" className="gap-1"><Eye className="h-4 w-4" /> Test it <ExternalLink className="h-3 w-3" /></Button></Link>}
            {live
              ? <Button variant="outline" size="sm" className="gap-1" disabled={busy === f.id} onClick={() => setConfirm({ f, publish: false })}>{busy === f.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />} Unpublish</Button>
              : <Button size="sm" className="gap-1" disabled={busy === f.id} onClick={() => setConfirm({ f, publish: true })}>{busy === f.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />} Publish</Button>}
          </div>
        </div>
      </div>
    );
  };
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin" title="Feature releases" description="Test new features privately, then publish them when you are happy. Unpublish any time and visitors go back to the previous page. As an admin you always see every feature, marked “Preview” while it is not live." />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => bulk(true)} className="gap-1"><Rocket className="h-4 w-4" /> Publish all new features</Button>
        <Button onClick={() => bulk(false)} variant="outline" className="gap-1"><Undo2 className="h-4 w-4" /> Unpublish all new features</Button>
      </div>
      <section className="space-y-3"><h2 className="eyebrow">New features</h2>{newOnes.map(card)}</section>
      <section className="space-y-3"><h2 className="eyebrow">Already released</h2>{FEATURES.filter((f) => !f.isNew).map(card)}</section>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.publish ? `Publish “${confirm?.f.name}”?` : `Unpublish “${confirm?.f.name}”?`}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.publish ? "Everyone who visits the site will see it straight away." : `Visitors go back to the previous version. ${confirm?.f.whenOff}`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => confirm && apply(confirm.f, confirm.publish)}>{confirm?.publish ? "Publish" : "Unpublish"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import { useAuth } from "@/contexts/AuthContext";
import { buildPendingItems, type PendingCounts, type PendingItem } from "@/lib/pendingApprovals";

const EMPTY: PendingCounts = {
  registrations: { count: 0 }, linkRegistrants: { count: 0 }, quickSignups: { count: 0 },
  extensions: { count: 0 }, reevaluations: { count: 0 },
  adminLogins: { count: 0 }, messages: { count: 0 }, applications: { count: 0 },
};

/** Pending admin sign-in requests come from the approval service (same call the Admin Controls page uses). */
async function countAdminLogins(): Promise<{ count: number; latest?: string }> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { count: 0 };
    const r = await fetch("/api/public/admin-approval", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: "list" }) });
    if (!r.ok) return { count: 0 };
    const j = await r.json();
    const rows: { email: string }[] = Array.isArray(j?.requests) ? j.requests : [];
    return { count: rows.length, latest: rows[0]?.email };
  } catch { return { count: 0 }; }
}

/** Admin-only: counts requests waiting for approval. Refreshes every 30 seconds and when the tab regains focus. */
export function useAdminPending(): { items: PendingItem[]; refresh: () => void } {
  const { isAdmin } = useAuth();
  const [items, setItems] = useState<PendingItem[]>([]);

  const refresh = useCallback(async () => {
    if (!isAdmin) { setItems([]); return; }
    const reg = () => supabase.from("registrations").select("name", { count: "exact" }).eq("status", "pending").order("created_at", { ascending: false }).limit(1);
    const safe = async <T,>(p: PromiseLike<T>, fallback: T): Promise<T> => { try { return await p; } catch { return fallback; } };
    const [plain, link, quick, ext, reeval, logins, msgs, apps] = await Promise.all([
      safe(reg().is("link_id", null).not("notes", "ilike", "Quick-start%"), null as any),
      safe(reg().not("link_id", "is", null), null as any),
      safe(reg().ilike("notes", "Quick-start%"), null as any),
      safe(supabase.from("codexam_settings" as any).select("value").eq("key", "slot_extension_requests").maybeSingle(), null as any),
      safe(supabase.from("reevaluation_requests" as any).select("*", { count: "exact" }).eq("status", "pending").limit(1), null as any),
      countAdminLogins(),
      safe(supabase.from("contact_messages").select("subject", { count: "exact" }).eq("is_read", false).order("created_at", { ascending: false }).limit(1), null as any),
      safe(supabase.from("applications").select("id, jobs(title)", { count: "exact" }).in("status", ["applied", "pending"]).order("created_at", { ascending: false }).limit(1), null as any),
    ]);
    const pend = (Array.isArray((ext as any)?.data?.value) ? (ext as any).data.value : []).filter((r: any) => r?.status === "pending");
    const counts: PendingCounts = {
      registrations: { count: plain?.count || 0, latest: plain?.data?.[0]?.name },
      linkRegistrants: { count: link?.count || 0, latest: link?.data?.[0]?.name },
      quickSignups: { count: quick?.count || 0, latest: quick?.data?.[0]?.name },
      extensions: { count: pend.length, latest: pend[pend.length - 1]?.name },
      adminLogins: logins,
      messages: { count: msgs?.count || 0, latest: msgs?.data?.[0]?.subject },
      applications: { count: apps?.count || 0, latest: (apps?.data?.[0] as any)?.jobs?.title },
      reevaluations: { count: reeval?.count || 0, latest: (reeval?.data?.[0] as any)?.student_name || (reeval?.data?.[0] as any)?.name },
    };
    setItems(buildPendingItems(counts ?? EMPTY));
  }, [isAdmin]);

  useEffect(() => {
    refresh();
    if (!isAdmin) return;
    const t = setInterval(refresh, 30000);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh, isAdmin]);

  return { items, refresh };
}

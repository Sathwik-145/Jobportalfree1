import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { currentFlags, isPublished, loadFlags, subscribeFlags } from "@/lib/features";

/** `live`: visitors can use it. `on`: this person sees it (live, or an admin previewing it). `preview`: shown only because they are an admin. */
export function useFeature(id: string) {
  const { isAdmin } = useAuth();
  const [, tick] = useState(0);
  useEffect(() => { loadFlags(); return subscribeFlags(() => tick((n) => n + 1)); }, []);
  const flags = currentFlags();
  const live = isPublished(id, flags);
  return { ready: flags !== null, live, on: live || isAdmin, preview: !live && isAdmin };
}

import { EVERYTHING } from "@/lib/navItems";
import { useAuth as useAuthForNav } from "@/contexts/AuthContext";

/** The student menu with each feature's badge/visibility following its publish state. */
export function useEverything() {
  const { isAdmin } = useAuthForNav();
  const [, tick] = useState(0);
  useEffect(() => { loadFlags(); return subscribeFlags(() => tick((n) => n + 1)); }, []);
  const flags = currentFlags();
  return EVERYTHING.map((g) => ({
    ...g,
    items: g.items.flatMap((it) => {
      if (!it.feature) return [it];
      const live = isPublished(it.feature, flags);
      if (live) return [{ ...it, badge: it.feature === "mock-interviews" ? "New" : it.badge }];
      if (isAdmin) return [{ ...it, badge: "Preview" }];
      return it.hideWhenOff ? [] : [it];
    }),
  }));
}

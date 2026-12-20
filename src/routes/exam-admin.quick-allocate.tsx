import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";
import ExamProtected from "@/components/ExamProtected";

const Page = lazyRouteComponent(() => import("@/exam/pages/admin/QuickAllocate"));

export const Route = createFileRoute("/exam-admin/quick-allocate")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Quick allocation · CodeXam admin | JobPortalFree" },
      { name: "description", content: "CodeXam admin: give a test to people by email." },
      { property: "og:title", content: "Quick allocation · CodeXam admin | JobPortalFree" },
      { property: "og:description", content: "CodeXam admin: give a test to people by email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: () => Page.preload?.(),
  component: () => <ExamProtected role="admin"><Page /></ExamProtected>,
});

import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/admin/AdminFeatures"));

export const Route = createFileRoute("/admin/features")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Feature releases · Admin | JobPortalFree" },
      { name: "description", content: "JobPortalFree admin: feature releases." },
      { property: "og:title", content: "Feature releases · Admin | JobPortalFree" },
      { property: "og:description", content: "JobPortalFree admin: feature releases." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

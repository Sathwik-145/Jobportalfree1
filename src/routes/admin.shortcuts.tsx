import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/admin/AdminShortcuts"));

export const Route = createFileRoute("/admin/shortcuts")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Keyboard shortcuts · Admin | JobPortalFree" },
      { name: "description", content: "JobPortalFree admin: keyboard shortcuts." },
      { property: "og:title", content: "Keyboard shortcuts · Admin | JobPortalFree" },
      { property: "og:description", content: "JobPortalFree admin: keyboard shortcuts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

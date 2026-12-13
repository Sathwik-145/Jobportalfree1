import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/Privacy"));

export const Route = createFileRoute("/privacy")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Privacy | JobPortalFree" },
      { name: "description", content: "How we handle your data, including private chat." },
      { property: "og:title", content: "Privacy | JobPortalFree" },
      { property: "og:description", content: "How we handle your data, including private chat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

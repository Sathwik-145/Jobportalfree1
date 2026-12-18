import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/Roadmap"));

export const Route = createFileRoute("/roadmap")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Roadmap | JobPortalFree" },
      { name: "description", content: "What we are building for JobPortalFree." },
      { property: "og:title", content: "Roadmap | JobPortalFree" },
      { property: "og:description", content: "What we are building for JobPortalFree." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

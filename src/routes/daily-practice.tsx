import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/DailyPractice"));

export const Route = createFileRoute("/daily-practice")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Daily practice | JobPortalFree" },
      { name: "description", content: "Five quick questions a day to build a streak." },
      { property: "og:title", content: "Daily practice | JobPortalFree" },
      { property: "og:description", content: "Five quick questions a day to build a streak." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

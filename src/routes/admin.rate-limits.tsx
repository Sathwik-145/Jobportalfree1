import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/admin/AdminRateLimits"));

export const Route = createFileRoute("/admin/rate-limits")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Rate limits · Admin | JobPortalFree" },
      { name: "description", content: "JobPortalFree admin: rate limits." },
      { property: "og:title", content: "Rate limits · Admin | JobPortalFree" },
      { property: "og:description", content: "JobPortalFree admin: rate limits." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

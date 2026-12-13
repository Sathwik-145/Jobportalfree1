import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/ChatHome"));

export const Route = createFileRoute("/c/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Private chat | JobPortalFree" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Page,
});

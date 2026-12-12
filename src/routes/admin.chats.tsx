import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/admin/AdminChats"));

export const Route = createFileRoute("/admin/chats")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Private chats · Admin | JobPortalFree" },
      { name: "description", content: "JobPortalFree admin: private chats." },
      { property: "og:title", content: "Private chats · Admin | JobPortalFree" },
      { property: "og:description", content: "JobPortalFree admin: private chats." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

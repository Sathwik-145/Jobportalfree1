import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/PrivateChats"));

export const Route = createFileRoute("/chats")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Private chats | JobPortalFree" },
      { name: "description", content: "Create a password-protected chat and share its link." },
      { property: "og:title", content: "Private chats | JobPortalFree" },
      { property: "og:description", content: "Create a password-protected chat and share its link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

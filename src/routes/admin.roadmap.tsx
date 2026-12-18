import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/admin/ManageRoadmap"));

export const Route = createFileRoute("/admin/roadmap")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Roadmap · Admin | JobPortalFree" },
      { name: "description", content: "JobPortalFree admin: roadmap." },
      { property: "og:title", content: "Roadmap · Admin | JobPortalFree" },
      { property: "og:description", content: "JobPortalFree admin: roadmap." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

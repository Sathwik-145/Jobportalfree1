import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

const Page = lazyRouteComponent(() => import("@/pages/ResumeCheck"));

export const Route = createFileRoute("/resume-check")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Resume keyword check | JobPortalFree" },
      { name: "description", content: "Compare your resume with a job description." },
      { property: "og:title", content: "Resume keyword check | JobPortalFree" },
      { property: "og:description", content: "Compare your resume with a job description." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

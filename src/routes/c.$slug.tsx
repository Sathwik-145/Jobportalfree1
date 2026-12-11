import { createFileRoute } from "@tanstack/react-router";
import { lazyRouteComponent } from "@tanstack/react-router";

const Room = lazyRouteComponent(() => import("@/pages/ChatRoom"));
function Page() { const { slug } = Route.useParams(); return <Room slug={slug} />; }

export const Route = createFileRoute("/c/$slug")({
  ssr: false,
  head: () => ({ meta: [{ title: "Private chat" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Page,
});

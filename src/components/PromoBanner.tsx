import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import { Youtube, ExternalLink, Megaphone, Radio, MessageSquareLock, ArrowRight, X } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { useFeature } from "@/hooks/useFeature";
import { colorStyle, useBannerStyles } from "@/lib/bannerStyles";

const CHAT_DISMISS = "chat-banner-dismissed";
export const CHAT_ID = "builtin-private-chat";

/** Built-in banner that announces Private chat. Shows only while that feature is published (admins see it as a preview). */
const PrivateChatBanner = () => {
  const feat = useFeature("private-chat");
  const styles = useBannerStyles();
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem(CHAT_DISMISS) === "1"; } catch { return false; } });
  if (!feat.on || hidden || styles[CHAT_ID]?.hidden) return null;
  const cs = colorStyle(styles[CHAT_ID]?.color);
  return (
    <div className="relative border-b bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-600 text-white" style={cs ?? undefined}>
      <Link to="/chats" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-10 py-2.5 text-sm">
        <MessageSquareLock className="h-5 w-5 shrink-0" />
        <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">New</span>
        <b>Private chat</b>
        <span className="opacity-90">Create a password-protected chat and share one short link. Nobody needs an account.</span>
        {feat.preview && <span className="rounded bg-amber-400 px-1.5 text-[10px] font-bold text-black">Preview</span>}
        <span className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline">Try it <ArrowRight className="h-3.5 w-3.5" /></span>
      </Link>
      <button type="button" aria-label="Dismiss" onClick={() => { setHidden(true); try { sessionStorage.setItem(CHAT_DISMISS, "1"); } catch { /* ignore */ } }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-white/20"><X className="h-4 w-4" /></button>
    </div>
  );
};

interface Banner {
  id: string;
  icon_type: string;
  title: string;
  subtitle: string | null;
  link_url: string | null;
}

const iconMap: Record<string, React.ElementType> = {
  youtube: Youtube,
  megaphone: Megaphone,
  radio: Radio,
  link: ExternalLink,
};

const PromoBanner = () => {
  const [banners, setBanners] = useState<Banner[]>([]);
  const styles = useBannerStyles();

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from("promo_banners")
        .select("id, icon_type, title, subtitle, link_url")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      setBanners(data || []);
    };
    fetch();
  }, []);

  return (
    <div className="space-y-0">
      <PrivateChatBanner />
      {banners.map((b) => {
        const Icon = iconMap[b.icon_type] || Megaphone;
        const cs = colorStyle(styles[b.id]?.color);
        const content = (
          <div className="flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium">
            <Icon className={`w-5 h-5 shrink-0 ${cs ? "" : "text-destructive"}`} />
            <span className="font-semibold">{b.title}</span>
            {b.subtitle && (
              <>
                <span className={cs ? "opacity-70" : "text-muted-foreground"}>•</span>
                <span className={cs ? "opacity-90" : "text-muted-foreground"}>{b.subtitle}</span>
              </>
            )}
            {b.link_url && <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />}
          </div>
        );

        return b.link_url ? (
          <a
            key={b.id}
            href={b.link_url}
            target="_blank"
            rel="noopener noreferrer"
            className={`block border-b transition-colors ${cs ? "hover:brightness-110" : "bg-accent/50 hover:bg-accent"}`}
            style={cs ?? undefined}
          >
            {content}
          </a>
        ) : (
          <div key={b.id} className={`border-b ${cs ? "" : "bg-accent/50"}`} style={cs ?? undefined}>
            {content}
          </div>
        );
      })}
    </div>
  );
};

export default PromoBanner;

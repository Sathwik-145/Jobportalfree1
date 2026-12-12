import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import { X } from "lucide-react";
import { countdownHeadlines, useFestival } from "@/lib/festivals";
import { useFeature } from "@/hooks/useFeature";

const HeadlineTicker = () => {
  const [headlines, setHeadlines] = useState<{ id: string; text: string }[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const { settings } = useFestival();
  const feat = useFeature("festival-countdown");
  const countdown = feat.on ? countdownHeadlines(settings).map((t) => (feat.preview ? `${t} (preview)` : t)) : [];

  useEffect(() => {
    const fetchHeadlines = async () => {
      const { data } = await supabase
        .from("headlines")
        .select("id, text")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      setHeadlines(data || []);
    };
    fetchHeadlines();
  }, []);

  if (dismissed || (headlines.length === 0 && countdown.length === 0)) return null;

  const tickerText = [...countdown, ...headlines.map((h) => h.text)].join("   •   ");

  return (
    <div className="relative bg-gradient-to-r from-primary via-primary to-accent text-primary-foreground overflow-hidden group shadow-sm">
      <div className="flex items-center h-8">
        <div className="flex-1 overflow-hidden">
          <div className="animate-marquee group-hover:[animation-play-state:paused] whitespace-nowrap inline-block">
            <span className="text-sm font-medium px-4">
              {tickerText}   •   {tickerText}
            </span>
          </div>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="shrink-0 p-1 mr-2 hover:bg-primary-foreground/20 rounded transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default HeadlineTicker;

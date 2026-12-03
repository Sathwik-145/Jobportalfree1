import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Consistent page title block: soft gradient, icon badge, title, short description and optional actions. */
const PageHeader = ({ icon: Icon, eyebrow, title, description, actions, align = "left", className }: {
  icon?: LucideIcon;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) => (
  <header className={cn(
    "relative mb-7 overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/15 via-card to-accent/40 p-6 sm:p-8",
    align === "center" && "text-center", className,
  )}>
    <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/10 blur-2xl" />
    <div className={cn("relative flex flex-wrap items-start gap-4", align === "center" ? "justify-center" : "justify-between")}>
      <div className={cn("min-w-0 max-w-2xl", align === "center" && "mx-auto")}>
        {(eyebrow || Icon) && (
          <p className={cn("mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary", align === "center" && "justify-center")}>
            {Icon && <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/10"><Icon className="h-4 w-4" /></span>}
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  </header>
);

export default PageHeader;

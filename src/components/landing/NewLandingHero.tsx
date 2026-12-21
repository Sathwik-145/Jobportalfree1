import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Sparkles, MapPin, Building2, Flame } from "lucide-react";
import { Link } from "@/lib/router-compat";
import type { LandingHeroProps } from "./LandingHero";

/** Two newer home designs: "nova" (immersive, centred, floating job cards) and "bento" (tidy grid of tiles). */
export default function NewLandingHero(p: LandingHeroProps) {
  const reduced = useReducedMotion();
  const rise = (i = 0) => ({ initial: reduced ? false as const : { opacity: 0, y: 26 }, animate: { opacity: 1, y: 0 }, transition: { duration: .7, delay: i * .08, ease: [.22, 1, .36, 1] as const } });
  const inView = (i = 0) => ({ initial: reduced ? false as const : { opacity: 0, y: 26 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-40px" }, transition: { duration: .55, delay: i * .07 } });
  const art = p.festivalArt ? <div className="mx-auto mb-6 max-w-3xl">{p.festivalArt}</div> : null;
  const jobCard = (j: LandingHeroProps["jobs"][number], i: number) => (
    <motion.div key={j.id} {...inView(i)} className="min-w-[250px] snap-start md:min-w-0">
      <Link to={`/jobs/${j.id}`} className="nova-card group block h-full rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><Building2 className="h-4 w-4" /></span><ArrowUpRight className="h-4 w-4 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" /></div>
        <p className="mt-3 line-clamp-2 font-display text-sm font-bold leading-snug">{j.title}</p>
        <p className="mt-1 truncate text-xs text-muted-foreground">{j.company}</p>
        {j.location && <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground"><MapPin className="h-3 w-3" />{j.location}</p>}
      </Link>
    </motion.div>
  );
  const stats = (cls: string) => (
    <div className={cls}>{p.stats.map((s, i) => (
      <motion.div key={s.label + i} {...inView(i)} className="nova-card rounded-2xl p-4">
        <s.icon className="mb-2 h-5 w-5 text-primary" />
        {p.statEditor ? p.statEditor(i) : <><p className="font-display text-2xl font-extrabold md:text-3xl">{s.value}</p><p className="text-xs font-semibold md:text-sm">{s.label}</p><p className="text-[11px] text-muted-foreground">{s.sub}</p></>}
      </motion.div>))}
    </div>
  );

  if (p.template === "nova") return (
    <section className="landing-hero hero-nova relative overflow-hidden">
      <div className="nova-blob nova-blob-a" aria-hidden="true" /><div className="nova-blob nova-blob-b" aria-hidden="true" /><div className="nova-blob nova-blob-c" aria-hidden="true" />
      <div className="grid-dots noise-fade absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="container relative px-4 py-12 md:py-20">
        {art}
        <div className="mx-auto max-w-4xl text-center">
          <motion.div {...rise()} className="nova-pill mx-auto mb-5 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5 text-primary" />{p.badge}</motion.div>
          <motion.h1 {...rise(1)} className="nova-title font-display font-extrabold">{p.title}</motion.h1>
          <motion.p {...rise(2)} className="mx-auto mt-5 max-w-2xl text-base text-muted-foreground md:text-lg">{p.description}</motion.p>
          <motion.div {...rise(3)} className="mx-auto mt-8 max-w-3xl text-left">{p.search}</motion.div>
          <motion.div {...rise(4)} className="mt-5 flex flex-wrap items-center justify-center gap-3">{p.ctas}</motion.div>
          <motion.div {...rise(5)} className="mt-4 flex justify-center">{p.live}</motion.div>
        </div>
        {p.jobs.length > 0 && (
          <div className="mt-12">
            <p className="mb-3 flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><Flame className="h-3.5 w-3.5 text-accent" /> Fresh openings</p>
            <div className="nova-scroll -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">{p.jobs.slice(0, 5).map(jobCard)}</div>
          </div>
        )}
        {stats("mt-10 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4")}
        <div className="mt-6 grid gap-3 md:grid-cols-3">{p.launch.map((x, i) => (
          <motion.div key={x.to} {...inView(i)}><Link to={x.to} className="nova-card nova-launch group flex h-full items-center gap-4 rounded-2xl p-5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-lg"><x.icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="block font-display font-bold">{x.t}</span><span className="block truncate text-xs text-muted-foreground">{x.d}</span></span>
            <ArrowUpRight className="h-5 w-5 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
          </Link></motion.div>))}
        </div>
      </div>
    </section>
  );

  // bento
  return (
    <section className="landing-hero hero-bento relative overflow-hidden">
      <div className="container px-4 py-8 md:py-12">
        {art}
        <div className="grid gap-4 lg:grid-cols-6">
          <motion.div {...rise()} className="nova-card relative overflow-hidden rounded-3xl p-6 md:p-9 lg:col-span-4 lg:row-span-2">
            <div className="nova-blob nova-blob-a opacity-60" aria-hidden="true" />
            <div className="relative">
              <div className="nova-pill mb-5 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5 text-primary" />{p.badge}</div>
              <h1 className="nova-title nova-title-left font-display font-extrabold">{p.title}</h1>
              <p className="mt-4 max-w-xl text-muted-foreground">{p.description}</p>
              <div className="mt-6">{p.search}</div>
              <div className="mt-4 flex flex-wrap items-center gap-3">{p.ctas}{p.live}</div>
            </div>
          </motion.div>
          <motion.div {...rise(2)} className="nova-card rounded-3xl p-5 lg:col-span-2">
            <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><Flame className="h-3.5 w-3.5 text-accent" /> Fresh openings</p>
            <ul className="space-y-2">{p.jobs.slice(0, 4).map(j => <li key={j.id}><Link to={`/jobs/${j.id}`} className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-primary/5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><Building2 className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{j.title}</span><span className="block truncate text-[11px] text-muted-foreground">{j.company}{j.location ? ` · ${j.location}` : ""}</span></span><ArrowUpRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" /></Link></li>)}
              {!p.jobs.length && <li className="text-sm text-muted-foreground">New openings appear here.</li>}</ul>
          </motion.div>
          {p.launch.map((x, i) => (
            <motion.div key={x.to} {...rise(i + 3)} className="lg:col-span-2"><Link to={x.to} className="nova-card nova-launch group flex h-full items-center gap-4 rounded-3xl p-5">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-lg"><x.icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-display font-bold">{x.t}</span><span className="block truncate text-xs text-muted-foreground">{x.d}</span></span>
              <ArrowUpRight className="h-5 w-5 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
            </Link></motion.div>))}
        </div>
        {stats("mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4")}
      </div>
    </section>
  );
}

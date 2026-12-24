"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import { ChevronRight, CloudRain, Flame, Wind } from "lucide-react";
import { ACCENT, RAIN_ACCENT, aqiColor, manilaTime, markerColor, valueLabel, type Loc, type Mode } from "@/lib/colors";

const ConditionsMap = dynamic(() => import("@/components/ConditionsMap"), {
  ssr: false,
  loading: () => <div className="skeleton h-[55vh] min-h-[340px] rounded-2xl" />,
});

const MODES: { id: Mode; label: string }[] = [
  { id: "aqi", label: "Air quality" },
  { id: "temp", label: "Temperature" },
  { id: "heat", label: "Heat index" },
];

// The pipeline runs hourly; three missed hours means something is wrong.
const STALE_MS = 3 * 60 * 60 * 1000;

// Legend colors come from markerColor, so they always match the map dots.
const sample = (mode: Mode, value: Partial<Loc>) => markerColor(mode, value as Loc);
const LEGEND: Record<Mode, [string, string][]> = {
  aqi: ([["Good 0–50", 25], ["Moderate 51–100", 75], ["Sensitive groups 101–150", 125], ["Unhealthy 151–200", 175], ["Very unhealthy 201+", 250]] as const)
    .map(([label, us_aqi]) => [label, sample("aqi", { us_aqi })]),
  temp: ([["24°C or less", 24], ["31°C", 31], ["38°C or more", 38]] as const)
    .map(([label, temperature_c]) => [label, sample("temp", { temperature_c })]),
  heat: (["Normal", "Caution", "Danger"] as const)
    .map((heat_index_category) => [heat_index_category, sample("heat", { heat_index_category })]),
};
const RANK_TITLE: Record<Mode, string> = { aqi: "Cleanest air first", temp: "Warmest first", heat: "Feels hottest first" };

/** Best air first, otherwise hottest first. Places with no data go last. */
function ranked(locations: Loc[], mode: Mode) {
  const value = (l: Loc) => (mode === "aqi" ? l.us_aqi : mode === "temp" ? l.temperature_c : l.apparent_temp_c);
  const dir = mode === "aqi" ? 1 : -1;
  return [...locations].sort((a, b) => {
    const x = value(a), y = value(b);
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return dir * (x - y);
  });
}

const placeHref = (name?: string) => (name ? `/place/${encodeURIComponent(name)}` : undefined);

export default function Home() {
  const [locations, setLocations] = useState<Loc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [staleSince, setStaleSince] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>("aqi");

  useEffect(() => {
    fetch("/api/conditions")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => {
        setLocations(d.locations);
        const last: string | null = d.lastSuccess;
        setStaleSince(last && Date.now() - Date.parse(last) > STALE_MS ? last : null);
      })
      .catch((e) => setError(`Could not load live data (${e.message}).`));
  }, [attempt]);

  const top = useMemo(() => {
    if (!locations?.length) return null;
    const by = (f: (l: Loc) => number | null, dir: 1 | -1) =>
      locations.filter((l) => f(l) !== null).sort((a, b) => dir * (f(a)! - f(b)!))[0];
    return {
      hottest: by((l) => l.apparent_temp_c, -1),
      cleanest: by((l) => l.us_aqi, 1),
      rainiest: by((l) => l.rain_next_6h_mm, -1),
      updated: locations.map((l) => l.observed_at).sort().at(-1)!,
    };
  }, [locations]);

  const rain = top?.rainiest?.rain_next_6h_mm ?? 0;

  return (
    <MotionConfig reducedMotion="user">
      <div style={{ "--accent": ACCENT[mode] } as React.CSSProperties} className="space-y-5">
        {error && (
          <div role="alert" className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm">
            <p>{error}</p>
            <button onClick={() => { setError(null); setAttempt((n) => n + 1); }}
              className="rounded-xl bg-[var(--accent)] px-3 py-2 font-semibold text-black">
              Try again
            </button>
          </div>
        )}
        {staleSince && (
          <p role="status" className="glass rounded-2xl border border-amber-500 p-4 text-sm">
            These readings may be out of date. The last successful update was{" "}
            {new Date(staleSince).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })} Manila time.
          </p>
        )}

        <section aria-label="Highlights" className="grid gap-3 sm:grid-cols-3">
          {!top && !error
            ? [0, 1, 2].map((i) => <div key={i} className="skeleton h-24 rounded-2xl" />)
            : top && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }} className="contents">
                <Highlight Icon={Flame} color={ACCENT.heat} title="Feels hottest"
                  main={top.hottest?.location} href={placeHref(top.hottest?.location)} sub={top.hottest?.apparent_temp_c != null ? `feels like ${top.hottest.apparent_temp_c.toFixed(1)}°C` : "no data"} />
                <Highlight Icon={Wind} color={aqiColor(top.cleanest?.us_aqi ?? null)} title="Cleanest air"
                  main={top.cleanest?.location} href={placeHref(top.cleanest?.location)} sub={top.cleanest?.us_aqi != null ? `US AQI ${top.cleanest.us_aqi}` : "no data"} />
                <Highlight Icon={CloudRain} color={RAIN_ACCENT} title="Rain in the next 6 hours"
                  main={rain >= 0.5 ? top.rainiest?.location : "Dry everywhere"} href={rain >= 0.5 ? placeHref(top.rainiest?.location) : undefined} sub={rain >= 0.5 ? `${rain.toFixed(1)} mm expected` : "less than 0.5 mm forecast"} />
              </motion.div>
            )}
        </section>

        <section aria-label="Map" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Color the map by" className="glass flex w-full rounded-2xl p-1 sm:w-auto">
              {MODES.map((m) => (
                <button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                  className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors ${mode === m.id ? "bg-[var(--accent)] font-semibold text-black" : "text-[var(--muted)] hover:text-inherit"}`}>
                  {m.label}
                </button>
              ))}
            </div>
            {top && <p className="text-sm text-[var(--muted)]">Updated {manilaTime(top.updated)} Manila time</p>}
          </div>
          {locations ? <ConditionsMap locations={locations} mode={mode} /> : !error && <div className="skeleton h-[55vh] min-h-[340px] rounded-2xl" />}
          {locations && (
            <ul aria-label="Map color key" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
              {LEGEND[mode].map(([label, color]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />{label}
                </li>
              ))}
            </ul>
          )}
        </section>

        {locations && locations.length > 0 && (
          <section aria-labelledby="places" className="space-y-3">
            <h2 id="places" className="font-semibold">All places <span className="text-sm font-normal text-[var(--muted)]">· {RANK_TITLE[mode]}</span></h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {ranked(locations, mode).map((l) => (
                <li key={l.location}>
                  <Link href={placeHref(l.location)!} className="glass flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:border-[var(--accent)]">
                    <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: markerColor(mode, l) }} />
                    <span className="min-w-0 flex-1 truncate">{l.location}</span>
                    <span className="text-sm text-[var(--muted)]">
                      {mode === "heat" && l.apparent_temp_c !== null ? `${l.apparent_temp_c.toFixed(1)}°C · ` : ""}{valueLabel(mode, l)}
                    </span>
                    <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--muted)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}

function Highlight({ Icon, color, title, main, sub, href }: {
  Icon: typeof Flame; color: string; title: string; main?: string; sub: string; href?: string;
}) {
  const body = (
    <>
      <span className="rounded-xl p-2.5" style={{ background: `${color}26`, color }}><Icon size={22} aria-hidden /></span>
      <div className="min-w-0">
        <p className="text-sm text-[var(--muted)]">{title}</p>
        <p className="truncate text-lg font-semibold">{main ?? "No data"}</p>
        <p className="text-sm text-[var(--muted)]">{sub}</p>
      </div>
    </>
  );
  const box = "glass flex items-center gap-4 rounded-2xl p-4";
  return href
    ? <Link href={href} className={`${box} transition-colors hover:border-[var(--accent)]`}>{body}</Link>
    : <div className={box}>{body}</div>;
}

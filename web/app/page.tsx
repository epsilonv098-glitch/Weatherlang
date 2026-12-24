"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { manilaTime, markerColor, valueLabel, type Loc, type Mode } from "@/lib/colors";

const ConditionsMap = dynamic(() => import("@/components/ConditionsMap"), {
  ssr: false,
  loading: () => <div className="skeleton h-[55vh] min-h-[340px] rounded-2xl lg:h-[75vh]" />,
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
    <div className="space-y-6">
      {error && (
        <div role="alert" className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p>{error}</p>
          <button onClick={() => { setError(null); setAttempt((n) => n + 1); }}
            className="rounded-xl bg-[var(--ink)] px-3 py-2 font-semibold text-[var(--bg)]">
            Try again
          </button>
        </div>
      )}
      {staleSince && (
        <p role="status" className="glass rounded-2xl border-l-4 border-l-amber-500 p-4">
          These readings may be out of date. The last successful update was{" "}
          {new Date(staleSince).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })} Manila time.
        </p>
      )}

      {top ? (
        <header className="space-y-2">
          <h1 className="max-w-3xl text-2xl leading-snug sm:text-3xl">
            {rain >= 0.5 && top.rainiest
              ? <>Expect rain in <Place name={top.rainiest.location} /> within 6 hours.</>
              : "Little or no rain is forecast for the next 6 hours."}
            {top.cleanest && <> The air is cleanest in <Place name={top.cleanest.location} />.</>}
            {top.hottest && <> It feels hottest in <Place name={top.hottest.location} />, about {Math.round(top.hottest.apparent_temp_c!)}°C.</>}
          </h1>
          <p className="text-[var(--muted)]">Updated {manilaTime(top.updated)}, Manila time</p>
        </header>
      ) : !error && <div className="skeleton h-20 max-w-3xl rounded-xl" />}

      {/* Cebu is long and thin, so on wide screens a tall map sits beside the list. */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <section aria-label="Map" className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:order-2">
          <div role="group" aria-label="Show readings for" className="glass flex rounded-2xl p-1">
            {MODES.map((m) => (
              <button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                className={`flex-1 whitespace-nowrap rounded-xl px-2 py-2 ${mode === m.id ? "bg-[var(--ink)] font-semibold text-[var(--bg)]" : "text-[var(--muted)]"}`}>
                {m.label}
              </button>
            ))}
          </div>
          {locations ? <ConditionsMap locations={locations} mode={mode} /> : !error && <div className="skeleton h-[55vh] min-h-[340px] rounded-2xl lg:h-[75vh]" />}
          {locations && (
            <ul aria-label="Map color key" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]">
              {LEGEND[mode].map(([label, color]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <Dot color={color} />{label}
                </li>
              ))}
            </ul>
          )}
        </section>

        {locations && locations.length > 0 && (
          <section aria-labelledby="places" className="min-w-0 space-y-2 lg:order-1">
            <h2 id="places" className="text-xl font-semibold">{RANK_TITLE[mode]}</h2>
            <ol className="glass divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
              {ranked(locations, mode).map((l) => (
                <li key={l.location}>
                  <Link href={placeHref(l.location)!} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--hover)]">
                    <Dot color={markerColor(mode, l)} />
                    <span className="min-w-0 flex-1 truncate">{l.location}</span>
                    <span className="tabular-nums text-[var(--muted)]">
                      {mode === "heat" && l.apparent_temp_c !== null ? `${l.apparent_temp_c.toFixed(1)}°C, ` : ""}{valueLabel(mode, l)}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="size-2.5 shrink-0 rounded-full ring-1 ring-black/25" style={{ background: color }} />;
}

function Place({ name }: { name: string }) {
  return <Link href={placeHref(name)!} className="underline decoration-[var(--accent)] decoration-2 underline-offset-4">{name}</Link>;
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { ComposableMap, Geographies, Geography } from 'react-simple-maps';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';
import type { PlanningAreaDemographic } from '@/lib/populationData';

type AtlasMetric = 'elderlyPct' | 'total' | 'estimatedMedianAge';

const METRIC_META: Record<
  AtlasMetric,
  { label: string; shortLabel: string; format: (v: number) => string; palette: string[]; unit: string }
> = {
  elderlyPct: {
    label: 'Seniors Share (65+)',
    shortLabel: '% Aged 65+',
    format: (v) => `${v.toFixed(1)}%`,
    // Colorblind-safe sequential warm botanical → terracotta ramp
    palette: ['#e8f0e8', '#b7d3be', '#e5c687', '#d98a4e', '#a83c2b'],
    unit: 'of residents',
  },
  total: {
    label: 'Resident Population',
    shortLabel: 'Total Residents',
    format: (v) => `${(v / 1000).toFixed(0)}k`,
    // Colorblind-safe sequential pale sage → deep botanical forest ramp
    palette: ['#edf3ee', '#bfd6c3', '#7ea889', '#427355', '#1d3b29'],
    unit: 'residents',
  },
  estimatedMedianAge: {
    label: 'Est. Median Age',
    shortLabel: 'Median Age',
    format: (v) => `${v.toFixed(1)} yrs`,
    // Colorblind-safe sequential slate-teal → indigo ramp
    palette: ['#e0f2fe', '#93c5fd', '#60a5fa', '#3b66b0', '#1e3a5f'],
    unit: 'years',
  },
};

export default function PopulationAtlasMap({
  planningAreas,
}: {
  planningAreas: PlanningAreaDemographic[];
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [geoData, setGeoData] = useState<any>(null);
  const [metric, setMetric] = useState<AtlasMetric>('elderlyPct');
  const [hoveredArea, setHoveredArea] = useState<PlanningAreaDemographic | null>(null);

  useEffect(() => {
    fetch('/sg.geojson')
      .then((r) => r.json())
      .then((d) => setGeoData(d))
      .catch((err) => console.error('Failed to load sg.geojson:', err));
  }, []);

  const areaLookup = useMemo(() => {
    const m = new Map<string, PlanningAreaDemographic>();
    for (const pa of planningAreas) {
      m.set(pa.planningArea, pa);
    }
    return m;
  }, [planningAreas]);

  // Compute 5 quantile buckets on meaningful residential areas (>= 2,000 residents)
  const { thresholds, getBucketColor } = useMemo(() => {
    const residential = planningAreas
      .filter((p) => p.total >= 2000)
      .map((p) => p[metric])
      .sort((a, b) => a - b);

    const palette = METRIC_META[metric].palette;
    if (residential.length < 5) {
      return {
        thresholds: [0, 0, 0, 0],
        getBucketColor: () => palette[2],
      };
    }

    const q = (p: number) => residential[Math.min(residential.length - 1, Math.floor(p * residential.length))];
    const t = [q(0.2), q(0.4), q(0.6), q(0.8)];

    const getColor = (val: number) => {
      if (val <= t[0]) return palette[0];
      if (val <= t[1]) return palette[1];
      if (val <= t[2]) return palette[2];
      if (val <= t[3]) return palette[3];
      return palette[4];
    };

    return { thresholds: t, getBucketColor: getColor };
  }, [planningAreas, metric]);

  const { oldestTowns, youngestTowns } = useMemo(() => {
    const major = planningAreas.filter((p) => p.total >= 10_000);
    const byElderly = [...major].sort((a, b) => b.elderlyPct - a.elderlyPct);
    return {
      oldestTowns: byElderly.slice(0, 5),
      youngestTowns: byElderly.slice(-5).reverse(),
    };
  }, [planningAreas]);

  const meta = METRIC_META[metric];

  return (
    <div className="space-y-6">
      {/* Metric Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 bg-[#243324]/5 p-1 rounded-xl">
          {(Object.keys(METRIC_META) as AtlasMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMetric(m)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                metric === m
                  ? 'bg-[#243324] text-[#FBF9F5] shadow-sm'
                  : 'text-[#243324]/70 hover:text-[#243324] hover:bg-white/60'
              }`}
            >
              {METRIC_META[m].label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#243324]/60">
          Hover or tap any planning area to inspect its GHS 2025 age profile
        </p>
      </div>

      {/* Interactive Choropleth Map */}
      <div className="w-full relative bg-[#eef6f8]/70 rounded-xl overflow-hidden border border-[#243324]/10 p-2 md:p-4">
        <div className="relative w-full h-[340px] sm:h-[460px] md:h-[540px] flex items-center justify-center">
          {!geoData && (
            <div className="animate-pulse text-[#243324]/50 text-sm">Loading Singapore planning area map...</div>
          )}
          {geoData && (
            <ComposableMap
              projection="geoMercator"
              projectionConfig={{
                scale: 130000,
                center: [103.8198, 1.3521],
              }}
              width={800}
              height={500}
              style={{ width: '100%', height: '100%' }}
            >
              <Geographies geography={geoData}>
                {({ geographies }) =>
                  geographies.map((geo) => {
                    const geoName = String(geo.properties?.name || '').toUpperCase();
                    const matched = areaLookup.get(geoName);
                    const hasData = matched && matched.total >= 500;
                    const fillColor = hasData ? getBucketColor(matched[metric]) : '#e5e7eb';

                    return (
                      <Geography
                        key={geo.rsmKey}
                        geography={geo}
                        fill={fillColor}
                        stroke="#ffffff"
                        strokeWidth={0.65}
                        style={{
                          default: { outline: 'none' },
                          hover: { fill: '#243324', outline: 'none', cursor: hasData ? 'pointer' : 'default' },
                          pressed: { outline: 'none' },
                        }}
                        onClick={() => {
                          if (matched) {
                            setHoveredArea((prev) =>
                              prev?.planningArea === matched.planningArea ? null : matched
                            );
                          }
                        }}
                        onMouseEnter={() => {
                          if (matched) setHoveredArea(matched);
                        }}
                        onMouseLeave={() => setHoveredArea(null)}
                      />
                    );
                  })
                }
              </Geographies>
            </ComposableMap>
          )}

          {/* Hover / Tap Card */}
          <AnimatePresence>
            {hoveredArea && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className="absolute bottom-2 left-2 right-2 sm:bottom-auto sm:top-4 sm:left-4 sm:right-auto z-30 pointer-events-auto"
              >
                <Card className="shadow-lg border-[#243324]/15 bg-white/95 backdrop-blur-sm min-w-[230px]">
                  <CardContent className="p-3.5 space-y-2 relative">
                    <button
                      type="button"
                      onClick={() => setHoveredArea(null)}
                      className="sm:hidden absolute top-2 right-2 text-[#243324]/40 hover:text-[#243324] text-xs p-1"
                      aria-label="Close area details"
                    >
                      ✕
                    </button>
                    <div className="font-serif font-semibold text-base text-[#243324] border-b border-[#243324]/10 pb-1">
                      {hoveredArea.displayName}
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                      <div>
                        <span className="text-[#243324]/55 block">Residents</span>
                        <span className="font-mono font-semibold text-[#243324]">
                          {hoveredArea.total.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#243324]/55 block">Est. Median Age</span>
                        <span className="font-mono font-semibold text-[#243324]">
                          {hoveredArea.estimatedMedianAge.toFixed(1)} yrs
                        </span>
                      </div>
                      <div>
                        <span className="text-[#243324]/55 block">Seniors (65+)</span>
                        <span className="font-mono font-semibold text-rose-700">
                          {hoveredArea.elderlyPct.toFixed(1)}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[#243324]/55 block">Youth (0–14)</span>
                        <span className="font-mono font-semibold text-emerald-700">
                          {hoveredArea.youthPct.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Quantitative Quantile Legend */}
          <div className="absolute top-2 right-2 sm:top-auto sm:bottom-4 sm:right-4 bg-white/95 backdrop-blur-md p-2.5 sm:p-3 rounded-xl border border-[#243324]/10 shadow-sm pointer-events-none z-20">
            <div className="text-[10px] font-semibold text-[#243324]/65 uppercase tracking-wider mb-1.5">
              {meta.shortLabel} (Quantiles)
            </div>
            <div className="space-y-1">
              {[
                { color: meta.palette[0], label: `≤ ${meta.format(thresholds[0])}` },
                { color: meta.palette[1], label: `${meta.format(thresholds[0])} – ${meta.format(thresholds[1])}` },
                { color: meta.palette[2], label: `${meta.format(thresholds[1])} – ${meta.format(thresholds[2])}` },
                { color: meta.palette[3], label: `${meta.format(thresholds[2])} – ${meta.format(thresholds[3])}` },
                { color: meta.palette[4], label: `> ${meta.format(thresholds[3])}` },
              ].map((b) => (
                <div key={b.label} className="flex items-center gap-2 text-[11px] text-[#243324]/80">
                  <span
                    className="w-3 h-3 rounded-sm border border-[#243324]/15 flex-shrink-0"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="font-mono">{b.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-2 text-[11px] text-[#243324]/50 pt-0.5">
                <span className="w-3 h-3 rounded-sm bg-[#e5e7eb] border border-[#243324]/10 flex-shrink-0" />
                <span>Non-residential / &lt;500</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Oldest vs Youngest Major Towns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-rose-50/40 border border-rose-900/10 rounded-xl p-4">
          <h4 className="font-serif text-base font-medium text-[#243324] mb-2">
            Most Aged Major Estates <span className="text-xs font-sans text-[#243324]/60">(Pop ≥ 10k)</span>
          </h4>
          <div className="space-y-2">
            {oldestTowns.map((t, i) => (
              <div key={t.planningArea} className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#243324]">
                  <span className="font-mono text-[#243324]/50 mr-2">{i + 1}.</span>
                  {t.displayName}
                </span>
                <span className="font-mono font-semibold text-rose-800">
                  {t.elderlyPct.toFixed(1)}% 65+ <span className="text-[#243324]/50 font-normal">({t.estimatedMedianAge}y)</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-emerald-50/40 border border-emerald-900/10 rounded-xl p-4">
          <h4 className="font-serif text-base font-medium text-[#243324] mb-2">
            Youngest Major Towns <span className="text-xs font-sans text-[#243324]/60">(Pop ≥ 10k)</span>
          </h4>
          <div className="space-y-2">
            {youngestTowns.map((t, i) => (
              <div key={t.planningArea} className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-[#243324]">
                  <span className="font-mono text-[#243324]/50 mr-2">{i + 1}.</span>
                  {t.displayName}
                </span>
                <span className="font-mono font-semibold text-emerald-800">
                  {t.elderlyPct.toFixed(1)}% 65+ <span className="text-[#243324]/50 font-normal">({t.estimatedMedianAge}y)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

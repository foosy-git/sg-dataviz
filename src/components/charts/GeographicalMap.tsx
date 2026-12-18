import { useMemo, useState, useEffect } from 'react';
import { ComposableMap, Geographies, Geography, Marker } from 'react-simple-maps';
import { geoCentroid } from 'd3-geo';
import { motion, AnimatePresence } from 'framer-motion';
import { Card, CardContent } from '@/components/ui/card';

// Mapping dataset town names to GeoJSON planning area names (if different)
const TOWN_MAP: Record<string, string> = {
  "KALLANG/WHAMPOA": "KALLANG",
  "CENTRAL AREA": "DOWNTOWN CORE",
};

// Colorblind-safe sequential warm botanical -> terracotta palette
const PALETTE = ['#e8f0e8', '#b7d3be', '#e5c687', '#d98a4e', '#a83c2b'];

function formatShortDollar(v: number): string {
  if (!Number.isFinite(v)) return '$0';
  return v >= 1_000_000 ? `$${(v / 1_000_000).toFixed(2)}M` : `$${Math.round(v / 1000)}k`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function GeographicalMap({ data }: { data: any[] }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [geoData, setGeoData] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [hoveredTown, setHoveredTown] = useState<any>(null);
  const [showLabels, setShowLabels] = useState<boolean>(false);

  useEffect(() => {
    fetch('/sg.geojson')
      .then(r => r.json())
      .then(d => setGeoData(d));
  }, []);

  const chartData = useMemo(() => {
    const map = new Map();
    data.forEach(d => {
      map.set(d.fullTown, d);
    });
    return map;
  }, [data]);

  // 5-bucket quantile thresholds with real dollar labels
  const { thresholds, getColor } = useMemo(() => {
    const prices = data
      .map(d => Number(d.medianPrice))
      .filter(p => Number.isFinite(p) && p > 0)
      .sort((a, b) => a - b);

    if (prices.length < 5) {
      return {
        thresholds: null as number[] | null,
        getColor: () => PALETTE[2],
      };
    }

    const q = (p: number) => prices[Math.min(prices.length - 1, Math.floor(p * prices.length))];
    const t = [q(0.2), q(0.4), q(0.6), q(0.8)];

    const fn = (price: number) => {
      if (price <= t[0]) return PALETTE[0];
      if (price <= t[1]) return PALETTE[1];
      if (price <= t[2]) return PALETTE[2];
      if (price <= t[3]) return PALETTE[3];
      return PALETTE[4];
    };

    return { thresholds: t, getColor: fn };
  }, [data]);

  if (!data || data.length === 0) {
    return <div className="h-[450px] w-full flex items-center justify-center text-[#243324]/50 bg-[#e0f2fe]/40 rounded-xl">No data available for map.</div>;
  }

  return (
    <div className="w-full relative bg-[#eef6f8]/70 rounded-xl overflow-hidden border border-[#243324]/10 p-2 md:p-4">
      <div className="flex items-center justify-between px-2 pb-2 text-xs text-[#243324]/65">
        <span>Hover or tap a town to view its median resale price &amp; volume</span>
        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className="px-2.5 py-1 rounded-md border border-[#243324]/15 bg-white/80 hover:bg-white text-[#243324] font-medium transition-colors"
        >
          {showLabels ? 'Hide Town Labels' : 'Show Town Labels'}
        </button>
      </div>
      <div className="relative w-full h-[340px] sm:h-[480px] md:h-[580px] flex items-center justify-center">
        {!geoData && (
          <div className="animate-pulse text-[#243324]/50">Loading Map...</div>
        )}
        {geoData && (
          <ComposableMap
            projection="geoMercator"
            projectionConfig={{
              scale: 130000,
              center: [103.8198, 1.3521] // Centered on Singapore
            }}
            width={800}
            height={500}
            style={{ width: '100%', height: '100%' }}
          >
            <Geographies geography={geoData}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const geoName = geo.properties.name.toUpperCase();
                  
                  // Try to find the matching town in our dataset
                  let matchedTown = chartData.get(geoName);
                  if (!matchedTown) {
                    const mappedName = Object.keys(TOWN_MAP).find(k => TOWN_MAP[k] === geoName);
                    if (mappedName) {
                      matchedTown = chartData.get(mappedName);
                    }
                  }

                  const fillColor = matchedTown ? getColor(matchedTown.medianPrice) : "#e5e7eb";
                  const centroid = geoCentroid(geo);

                  return (
                    <g key={geo.rsmKey}>
                      <Geography
                        geography={geo}
                        fill={fillColor}
                        stroke="#ffffff"
                        strokeWidth={0.6}
                        style={{
                          default: { outline: "none" },
                          hover: { fill: "#243324", outline: "none", cursor: matchedTown ? 'pointer' : 'default' },
                          pressed: { outline: "none" },
                        }}
                        onClick={() => {
                          if (matchedTown) {
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            setHoveredTown((prev: any) => prev?.fullTown === matchedTown.fullTown ? null : matchedTown);
                          }
                        }}
                        onMouseEnter={() => {
                          if (matchedTown) setHoveredTown(matchedTown);
                        }}
                        onMouseLeave={() => {
                          setHoveredTown(null);
                        }}
                      />
                      {showLabels && matchedTown && (
                        <Marker coordinates={centroid}>
                          <circle r={2} fill="#ffffff" stroke="#243324" strokeWidth={0.6} />
                          <text
                            textAnchor="middle"
                            y={-5}
                            style={{
                              fontFamily: "inherit",
                              fontSize: "6.5px",
                              fill: "#1F2B1D",
                              fontWeight: 700,
                              pointerEvents: 'none',
                              paintOrder: 'stroke',
                              stroke: '#ffffff',
                              strokeWidth: '2px',
                              strokeLinejoin: 'round',
                            }}
                          >
                            {matchedTown.fullTown}
                          </text>
                        </Marker>
                      )}
                    </g>
                  );
                })
              }
            </Geographies>
          </ComposableMap>
        )}

        <AnimatePresence>
          {hoveredTown && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute bottom-2 left-2 right-2 sm:bottom-auto sm:top-4 sm:left-4 sm:right-auto z-30 pointer-events-auto"
            >
              <Card className="shadow-lg border-[#243324]/15 bg-white/95 backdrop-blur-sm min-w-[205px]">
                <CardContent className="p-3 sm:p-4 space-y-1.5 sm:space-y-2 relative">
                  <button 
                    type="button"
                    onClick={() => setHoveredTown(null)}
                    className="sm:hidden absolute top-2 right-2 text-[#243324]/40 hover:text-[#243324] text-xs p-1"
                    aria-label="Close details"
                  >
                    ✕
                  </button>
                  <div className="font-serif font-semibold text-base sm:text-lg text-[#243324] border-b border-[#243324]/10 pb-1 pr-6 sm:pr-0">
                    {hoveredTown.fullTown}
                  </div>
                  <div>
                    <div className="text-[10px] sm:text-[11px] font-sans font-medium uppercase tracking-wider text-[#243324]/60">
                      Median Resale Price
                    </div>
                    <div className="text-xl sm:text-2xl font-bold font-serif tracking-tight text-[#243324]">
                      ${hoveredTown.medianPrice.toLocaleString()}
                    </div>
                  </div>
                  {hoveredTown.volume !== undefined && (
                    <div className="text-xs text-[#243324]/70 pt-1.5 border-t border-[#243324]/5 flex items-center justify-between gap-4">
                      <span className="font-medium text-[#243324]/60">Volume</span>
                      <span className="font-semibold text-[#243324]">{hoveredTown.volume.toLocaleString()} flats</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quantitative Colorblind-Safe Quantile Legend */}
        <div className="absolute top-2 right-2 sm:top-auto sm:bottom-4 sm:right-4 bg-white/95 backdrop-blur-md p-2.5 sm:p-3 rounded-xl border border-[#243324]/10 shadow-sm pointer-events-none z-20">
          <div className="text-[9px] sm:text-[10px] font-semibold text-[#243324]/65 uppercase tracking-wider mb-1.5">
            Median Resale Price
          </div>
          {thresholds ? (
            <div className="space-y-1">
              {[
                { color: PALETTE[0], label: `≤ ${formatShortDollar(thresholds[0])}` },
                { color: PALETTE[1], label: `${formatShortDollar(thresholds[0])} – ${formatShortDollar(thresholds[1])}` },
                { color: PALETTE[2], label: `${formatShortDollar(thresholds[1])} – ${formatShortDollar(thresholds[2])}` },
                { color: PALETTE[3], label: `${formatShortDollar(thresholds[2])} – ${formatShortDollar(thresholds[3])}` },
                { color: PALETTE[4], label: `> ${formatShortDollar(thresholds[3])}` },
              ].map((b) => (
                <div key={b.label} className="flex items-center gap-2 text-[11px] text-[#243324]/80">
                  <span className="w-3 h-3 rounded-sm border border-[#243324]/15 flex-shrink-0" style={{ backgroundColor: b.color }} />
                  <span className="font-mono">{b.label}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-[#243324]/80">
              <span className="w-3 h-3 rounded-sm" style={{ backgroundColor: PALETTE[2] }} />
              <span>Selected town(s)</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

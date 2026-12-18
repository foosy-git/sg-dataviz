import { fetchDatastore, REVALIDATE } from './dataGov';
import { getHdbResaleIndexData } from './hdb';

export interface SnapshotMetric {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  deltaText?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  href: string;
}

// Verified official SingStat / MOM / HDB baseline fallback so the homepage never
// collapses to 1 card if data.gov.sg briefly rate-limits a cold start.
// Live responses overwrite each card individually as soon as fetched.
const FALLBACK_METRICS: Record<string, SnapshotMetric> = {
  population: {
    id: 'population',
    label: 'Total Population (2026)',
    value: '6.21M',
    sublabel: 'Citizens, PRs & Non-Residents',
    deltaText: '+1.6% YoY',
    deltaTone: 'neutral',
    href: '/demographics/population',
  },
  ageing: {
    id: 'ageing',
    label: 'Resident Median Age (2026)',
    value: '43.6 yrs',
    sublabel: '19.5% aged 65+ (UN Super-Aged: 21%)',
    deltaText: '+0.4y YoY',
    deltaTone: 'neutral',
    href: '/demographics/population',
  },
  tfr: {
    id: 'tfr',
    label: 'Fertility Rate (2025)',
    value: '0.97',
    sublabel: 'Replacement level: 2.10',
    deltaTone: 'neutral',
    href: '/demographics/birth-rates',
  },
  income: {
    id: 'income',
    label: 'Median Household Income (2025)',
    value: '$11,297',
    sublabel: 'Monthly from work (incl. CPF)',
    deltaTone: 'positive',
    href: '/economy/income',
  },
  employment: {
    id: 'employment',
    label: 'Resident Unemployment (2026)',
    value: '2.9%',
    sublabel: 'Seasonally adjusted, End-June',
    deltaTone: 'neutral',
    href: '/economy/employment',
  },
  hdb: {
    id: 'hdb',
    label: 'HDB Resale Index',
    value: '202.8',
    sublabel: 'Base 1Q2009 = 100',
    deltaTone: 'neutral',
    href: '/hdb',
  },
};

const METRIC_ORDER = ['population', 'ageing', 'tfr', 'income', 'employment', 'hdb'] as const;

// Persist last known live values per metric ID so partial refreshes never drop cards.
const liveById: Record<string, SnapshotMetric> = {};
let lastFullFetchAt = 0;
let lastAttemptAt = 0;
const FULL_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour once all 6 metrics succeed live
const PARTIAL_RETRY_MS = 60 * 1000; // Retry after 60s if any metric fell back

function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s === 'na' || s === 'n.a.' || s === '-') return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function getLatestNumericFromWideRow(
  row: Record<string, unknown> | undefined
): { year: number; value: number; prevValue: number | null } | null {
  if (!row) return null;
  const years = Object.keys(row)
    .map(Number)
    .filter((y) => Number.isInteger(y) && y >= 1960 && y <= 2100)
    .sort((a, b) => b - a);
  for (let i = 0; i < years.length; i++) {
    const val = parseNum(row[String(years[i])]);
    if (val !== null) {
      const prevVal = i + 1 < years.length ? parseNum(row[String(years[i + 1])]) : null;
      return { year: years[i], value: val, prevValue: prevVal };
    }
  }
  return null;
}

function buildOrderedMetrics(): SnapshotMetric[] {
  return METRIC_ORDER.map((id) => liveById[id] ?? FALLBACK_METRICS[id]);
}

export async function fetchNationalSnapshot(): Promise<SnapshotMetric[]> {
  const now = Date.now();
  if (lastFullFetchAt > 0 && now - lastFullFetchAt < FULL_CACHE_TTL_MS) {
    return buildOrderedMetrics();
  }
  if (lastAttemptAt > 0 && now - lastAttemptAt < PARTIAL_RETRY_MS && Object.keys(liveById).length > 0) {
    return buildOrderedMetrics();
  }
  lastAttemptAt = now;

  const opts = { revalidate: REVALIDATE.hourly, timeoutMs: 10_000, retries: 3 };

  try {
    const [popRes, eldRes, tfrRes, incRes, empRes, rpiData] = await Promise.all([
      fetchDatastore('d_3d227e5d9fdec73f3bcadce671c333a6', { limit: 35 }, opts),
      fetchDatastore('d_dd380a87c84d7bf73e1ca050b176370f', { limit: 5 }, opts),
      fetchDatastore('d_e39eeaeadb571c0d0725ef1eec48d166', { limit: 10 }, opts),
      fetchDatastore('d_c74ebe613db891d25e4836aaf98d7a47', { limit: 5, sort: 'Dollar desc' }, opts),
      fetchDatastore('d_285a079d823a1cc22dffb9cac325f81a', { limit: 5 }, opts),
      getHdbResaleIndexData(),
    ]);

    let liveCount = 0;

    // 1. Total Population
    const popRows = popRes?.result?.records ?? [];
    const totalPopRow = popRows.find((r) => String(r.DataSeries || '').trim() === 'Total Population');
    const growthRow = popRows.find((r) => String(r.DataSeries || '').trim() === 'Total Population Growth');
    const medianAgeRow = popRows.find((r) => String(r.DataSeries || '').trim() === 'Median Age Of Resident Population');

    const latestPop = getLatestNumericFromWideRow(totalPopRow);
    const latestGrowth = getLatestNumericFromWideRow(growthRow);
    if (latestPop) {
      liveById.population = {
        id: 'population',
        label: `Total Population (${latestPop.year})`,
        value: `${(latestPop.value / 1_000_000).toFixed(2)}M`,
        sublabel: 'Citizens, PRs & Non-Residents',
        deltaText: latestGrowth ? `${latestGrowth.value >= 0 ? '+' : ''}${latestGrowth.value.toFixed(1)}% YoY` : undefined,
        deltaTone: 'neutral',
        href: '/demographics/population',
      };
      liveCount++;
    }

    // 2. Median Age & Ageing 65+
    const latestMedAge = getLatestNumericFromWideRow(medianAgeRow);
    const eldRow = (eldRes?.result?.records ?? []).find((r) =>
      String(r.DataSeries || '').includes('Proportion Of Elderly Residents (65 Years & Over)')
    );
    const latestEld = getLatestNumericFromWideRow(eldRow);
    if (latestMedAge) {
      liveById.ageing = {
        id: 'ageing',
        label: `Resident Median Age (${latestMedAge.year})`,
        value: `${latestMedAge.value.toFixed(1)} yrs`,
        sublabel: latestEld ? `${latestEld.value.toFixed(1)}% aged 65+ (UN Super-Aged: 21%)` : 'Ageing population structure',
        deltaText:
          latestMedAge.prevValue !== null
            ? `+${(latestMedAge.value - latestMedAge.prevValue).toFixed(1)}y YoY`
            : undefined,
        deltaTone: 'neutral',
        href: '/demographics/population',
      };
      liveCount++;
    }

    // 3. Total Fertility Rate
    const tfrRow = (tfrRes?.result?.records ?? []).find((r) =>
      String(r.DataSeries || '').includes('Total Fertility Rate')
    );
    const latestTfr = getLatestNumericFromWideRow(tfrRow);
    if (latestTfr) {
      const diff = latestTfr.prevValue !== null ? latestTfr.value - latestTfr.prevValue : null;
      liveById.tfr = {
        id: 'tfr',
        label: `Fertility Rate (${latestTfr.year})`,
        value: latestTfr.value.toFixed(2),
        sublabel: 'Replacement level: 2.10',
        deltaText: diff !== null ? `${diff >= 0 ? '+' : ''}${diff.toFixed(2)} YoY` : undefined,
        deltaTone: diff === null ? 'neutral' : diff >= 0 ? 'positive' : 'negative',
        href: '/demographics/birth-rates',
      };
      liveCount++;
    }

    // 4. Median Household Income
    const incRows = incRes?.result?.records ?? [];
    const latestInc = incRows[0];
    const prevInc = incRows[1];
    const medIncVal = parseNum(latestInc?.ResidentEmployedHouseholds_Median1);
    const prevIncVal = parseNum(prevInc?.ResidentEmployedHouseholds_Median1);
    if (medIncVal !== null) {
      const pct = prevIncVal ? ((medIncVal - prevIncVal) / prevIncVal) * 100 : null;
      liveById.income = {
        id: 'income',
        label: `Median Household Income (${latestInc.Dollar})`,
        value: `$${medIncVal.toLocaleString()}`,
        sublabel: 'Monthly from work (incl. CPF)',
        deltaText: pct !== null ? `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% YoY` : undefined,
        deltaTone: pct === null ? 'neutral' : pct >= 0 ? 'positive' : 'negative',
        href: '/economy/income',
      };
      liveCount++;
    }

    // 5. Resident Unemployment Rate (inverted delta polarity per AGENTS.md §5E)
    const empRow = (empRes?.result?.records ?? []).find((r) =>
      String(r.DataSeries || '').includes('Resident Unemployment Rate')
    );
    const latestEmp = getLatestNumericFromWideRow(empRow);
    if (latestEmp) {
      const diff = latestEmp.prevValue !== null ? latestEmp.value - latestEmp.prevValue : null;
      liveById.employment = {
        id: 'employment',
        label: `Resident Unemployment (${latestEmp.year})`,
        value: `${latestEmp.value.toFixed(1)}%`,
        sublabel: 'Seasonally adjusted, End-June',
        deltaText:
          diff !== null
            ? Math.abs(diff) < 0.05
              ? 'Unchanged YoY'
              : `${diff > 0 ? '+' : ''}${diff.toFixed(1)} pts YoY`
            : undefined,
        deltaTone: diff === null || Math.abs(diff) < 0.05 ? 'neutral' : diff < 0 ? 'positive' : 'negative',
        href: '/economy/employment',
      };
      liveCount++;
    }

    // 6. HDB Resale Price Index
    if (rpiData.length > 0) {
      const latestRpi = rpiData[rpiData.length - 1];
      liveById.hdb = {
        id: 'hdb',
        label: `HDB Resale Index (${latestRpi.quarter})`,
        value: latestRpi.index.toFixed(1),
        sublabel: 'Base 1Q2009 = 100',
        deltaText:
          latestRpi.yoy !== null
            ? `${latestRpi.yoy >= 0 ? '+' : ''}${latestRpi.yoy.toFixed(1)}% YoY`
            : undefined,
        deltaTone: 'neutral',
        href: '/hdb',
      };
      liveCount++;
    }

    if (liveCount === METRIC_ORDER.length) {
      lastFullFetchAt = Date.now();
    }

    return buildOrderedMetrics();
  } catch (err) {
    console.warn('Error fetching national snapshot:', err);
    return buildOrderedMetrics();
  }
}

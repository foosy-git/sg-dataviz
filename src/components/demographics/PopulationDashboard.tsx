'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Users,
  HeartPulse,
  Play,
  Pause,
  Download,
  TrendingUp,
  MapPin,
  Search,
  ArrowUpDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import DashboardNav from '@/components/ui/DashboardNav';
import DataSourcePopover from '@/components/ui/DataSourcePopover';
import { DATA_SOURCES } from '@/lib/dataSourceConfig';
import PopulationAtlasMap from './PopulationAtlasMap';
import type { EthnicGroupKey, PopulationDashboardData } from '@/lib/populationData';

const ETHNIC_LABELS: Record<EthnicGroupKey, string> = {
  all: 'All Residents',
  chinese: 'Chinese',
  malays: 'Malays',
  indians: 'Indians',
  others: 'Others',
};

const MILESTONES = [
  { year: 1965, label: 'Independence' },
  { year: 2003, label: 'SARS' },
  { year: 2008, label: 'GFC' },
  { year: 2020, label: 'COVID-19' },
];

export default function PopulationDashboard({ data }: { data: PopulationDashboardData }) {
  const [timeRange, setTimeRange] = useState<'all' | 'since1980' | 'since2000' | 'last15'>('since1980');
  const [pyramidYear, setPyramidYear] = useState<number>(
    data.pyramidYears[data.pyramidYears.length - 1] ?? 2026
  );
  const [ethnicGroup, setEthnicGroup] = useState<EthnicGroupKey>('all');
  const [isPlaying, setIsPlaying] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [sortDesc, setSortDesc] = useState(true);

  const minPyrYear = data.pyramidYears[0] ?? 1960;
  const maxPyrYear = data.pyramidYears[data.pyramidYears.length - 1] ?? 2026;

  // Auto-advance pyramid animation
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setPyramidYear((prev) => {
        if (prev >= maxPyrYear) {
          setIsPlaying(false);
          return maxPyrYear;
        }
        return prev + 1;
      });
    }, 320);
    return () => clearInterval(timer);
  }, [isPlaying, maxPyrYear]);

  // Latest available metrics (walking back if latest year has 'na' for specific series)
  const latestPop = useMemo(
    () => [...data.annualSeries].reverse().find((d) => d.totalPopulation !== null) ?? data.annualSeries[data.annualSeries.length - 1],
    [data.annualSeries]
  );
  const prevPop = useMemo(
    () => data.annualSeries.find((d) => d.year === (latestPop?.year ?? 2026) - 1) ?? null,
    [data.annualSeries, latestPop]
  );
  const latestElderly = useMemo(
    () => [...data.annualSeries].reverse().find((d) => d.elderlyPct65Plus !== null) ?? latestPop,
    [data.annualSeries, latestPop]
  );
  const latestLifeExp = useMemo(
    () => [...data.annualSeries].reverse().find((d) => d.lifeExpTotal !== null) ?? latestPop,
    [data.annualSeries, latestPop]
  );
  const latestAlone = useMemo(
    () => [...data.annualSeries].reverse().find((d) => d.elderlyLivingAloneCount !== null) ?? latestPop,
    [data.annualSeries, latestPop]
  );
  const latestEldLabour = useMemo(
    () => [...data.annualSeries].reverse().find((d) => d.elderlyLabourForcePct !== null) ?? latestPop,
    [data.annualSeries, latestPop]
  );
  const year2000 = useMemo(
    () => data.annualSeries.find((d) => d.year === 2000) ?? null,
    [data.annualSeries]
  );

  // Filtered annual series for timeline charts
  const filteredSeries = useMemo(() => {
    return data.annualSeries.filter((d) => {
      if (timeRange === 'all') return true;
      if (timeRange === 'since1980') return d.year >= 1980;
      if (timeRange === 'since2000') return d.year >= 2000;
      if (timeRange === 'last15') return d.year >= data.latestYear - 15;
      return true;
    });
  }, [data.annualSeries, data.latestYear, timeRange]);

  const compositionSeries = useMemo(
    () => filteredSeries.filter((d) => d.citizenPopulation !== null && d.nonResidentPopulation !== null),
    [filteredSeries]
  );

  const ageingSeries = useMemo(
    () => filteredSeries.filter((d) => d.elderlyPct65Plus !== null),
    [filteredSeries]
  );

  const supportSeries = useMemo(
    () => filteredSeries.filter((d) => d.oldAgeSupportRatio20_64 !== null),
    [filteredSeries]
  );

  const lifeExpSeries = useMemo(
    () => filteredSeries.filter((d) => d.lifeExpTotal !== null),
    [filteredSeries]
  );

  // Current population pyramid data (reversed so oldest is at the top; male negative for left side)
  const { pyramidChartData, pyramidMaxVal, cohortSummary } = useMemo(() => {
    const rawBands = data.pyramids[ethnicGroup]?.[pyramidYear] ?? [];
    let totalMale = 0;
    let totalFemale = 0;
    let youth = 0;
    let working = 0;
    let seniors = 0;
    let maxAbs = 10_000;

    for (const b of rawBands) {
      totalMale += b.male;
      totalFemale += b.female;
      const sum = b.male + b.female;
      if (b.male > maxAbs) maxAbs = b.male;
      if (b.female > maxAbs) maxAbs = b.female;

      if (b.ageGroup === '0 - 4' || b.ageGroup === '5 - 9' || b.ageGroup === '10 - 14') {
        youth += sum;
      } else if (
        b.ageGroup.startsWith('65') ||
        b.ageGroup.startsWith('70') ||
        b.ageGroup.startsWith('75') ||
        b.ageGroup.startsWith('80') ||
        b.ageGroup.startsWith('85') ||
        b.ageGroup.startsWith('90')
      ) {
        seniors += sum;
      } else {
        working += sum;
      }
    }

    // Keep consistent scale per ethnic group across years so animation visibly shows growth & ageing
    let groupPeak = maxAbs;
    const allGroupYears = data.pyramids[ethnicGroup] ?? {};
    for (const bands of Object.values(allGroupYears)) {
      for (const b of bands) {
        if (b.male > groupPeak) groupPeak = b.male;
        if (b.female > groupPeak) groupPeak = b.female;
      }
    }
    const roundedMax = Math.ceil((groupPeak * 1.08) / 10_000) * 10_000;

    const total = totalMale + totalFemale || 1;
    const chartData = [...rawBands].reverse().map((b) => ({
      ageGroup: b.ageGroup,
      maleNeg: -b.male,
      male: b.male,
      female: b.female,
    }));

    return {
      pyramidChartData: chartData,
      pyramidMaxVal: roundedMax,
      cohortSummary: {
        total: totalMale + totalFemale,
        youthPct: ((youth / total) * 100).toFixed(1),
        workingPct: ((working / total) * 100).toFixed(1),
        seniorsPct: ((seniors / total) * 100).toFixed(1),
      },
    };
  }, [data.pyramids, ethnicGroup, pyramidYear]);

  // Table rows
  const tableRows = useMemo(() => {
    let rows = [...data.annualSeries].filter((r) => r.totalPopulation !== null);
    if (tableSearch.trim()) {
      rows = rows.filter((r) => String(r.year).includes(tableSearch.trim()));
    }
    if (sortDesc) rows.reverse();
    return rows;
  }, [data.annualSeries, tableSearch, sortDesc]);

  const handleExportCSV = () => {
    const headers = [
      'Year',
      'Total Population',
      'Citizens',
      'Permanent Residents',
      'Non-Residents',
      'Total Growth (%)',
      'Population Density (per sq km)',
      'Median Age (Resident)',
      'Elderly 65+ Share (%)',
      'Old-Age Support Ratio (20-64 / 65+)',
      'Life Expectancy at Birth (Total)',
    ];
    const rows = data.annualSeries
      .filter((r) => r.totalPopulation !== null)
      .map((r) => [
        r.year,
        r.totalPopulation ?? '',
        r.citizenPopulation ?? '',
        r.prPopulation ?? '',
        r.nonResidentPopulation ?? '',
        r.totalGrowthPct ?? '',
        r.populationDensity ?? '',
        r.medianAgeResident ?? '',
        r.elderlyPct65Plus ?? '',
        r.oldAgeSupportRatio20_64 ?? '',
        r.lifeExpTotal ?? '',
      ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `singapore_population_demographics_1960_${data.latestYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const citizenShare =
    latestPop?.citizenPopulation && latestPop?.totalPopulation
      ? ((latestPop.citizenPopulation / latestPop.totalPopulation) * 100).toFixed(1)
      : null;
  const nonResShare =
    latestPop?.nonResidentPopulation && latestPop?.totalPopulation
      ? ((latestPop.nonResidentPopulation / latestPop.totalPopulation) * 100).toFixed(1)
      : null;
  const medianAgeDelta2000 =
    latestPop?.medianAgeResident && year2000?.medianAgeResident
      ? (latestPop.medianAgeResident - year2000.medianAgeResident).toFixed(1)
      : null;

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#243324] pb-24 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full border-b border-[#243324]/10 bg-[#FBF9F5]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#243324]/70 hover:text-[#243324] transition-colors py-1.5 px-3 rounded-md shadow-sm border border-[#243324]/10 bg-white/70 hover:bg-white"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Portal</span>
            </Link>
            <div className="h-6 w-px bg-[#243324]/10 hidden md:block" />
            <div className="flex items-center gap-2">
              <div className="bg-[#243324] text-[#FBF9F5] p-1.5 rounded-lg shadow-sm">
                <Users className="w-4 h-4" />
              </div>
              <span className="font-serif text-lg font-medium tracking-tight hidden sm:inline">
                Population &amp; Ageing
              </span>
            </div>
          </div>
          <DashboardNav />
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-10">
        {/* Hero */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="inline-block px-3 py-1 mb-3 rounded-full bg-[#E8DCC4]/60 border border-[#243324]/10 text-xs font-semibold uppercase tracking-wider text-[#243324]">
              Demographics • National Profile
            </div>
            <div className="flex items-center gap-3.5 mb-3 flex-wrap">
              <h1 className="text-3xl sm:text-5xl font-serif text-[#243324] tracking-tight leading-tight">
                Population, Ageing &amp; Spatial Atlas
              </h1>
              <DataSourcePopover source={DATA_SOURCES.population} />
            </div>
            <p className="text-base sm:text-lg text-[#243324]/70 max-w-3xl leading-relaxed">
              Comprehensive demographic profile of Singapore — tracking population composition, six decades of age-structure transformation, super-aged milestones, life expectancy, and town-level ageing from SingStat.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <Select value={timeRange} onValueChange={(v) => v && setTimeRange(v as typeof timeRange)}>
              <SelectTrigger className="w-[170px] bg-white border-[#243324]/20">
                <SelectValue>
                  {timeRange === 'all'
                    ? '1960 – Present'
                    : timeRange === 'since1980'
                    ? '1980 – Present'
                    : timeRange === 'since2000'
                    ? '2000 – Present'
                    : 'Last 15 Years'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">1960 – Present</SelectItem>
                <SelectItem value="since1980">1980 – Present</SelectItem>
                <SelectItem value="since2000">2000 – Present</SelectItem>
                <SelectItem value="last15">Last 15 Years</SelectItem>
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-[#243324] text-[#FBF9F5] hover:bg-[#3B4D36] transition-colors shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          </div>
        </div>

        {/* Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-[#243324]/60 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Total Population ({latestPop?.year})
                </span>
                <Users className="w-4 h-4 text-[#3B4D36]" />
              </div>
              <div className="text-3xl sm:text-4xl font-serif text-[#243324]">
                {latestPop?.totalPopulation ? `${(latestPop.totalPopulation / 1_000_000).toFixed(2)}M` : 'N/A'}
              </div>
              <div className="mt-2 text-xs text-[#243324]/70 space-y-0.5">
                <div className="font-medium text-emerald-700 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {latestPop?.totalGrowthPct !== null ? `+${latestPop.totalGrowthPct}% YoY` : ''}
                  {prevPop?.totalPopulation && latestPop?.totalPopulation
                    ? ` (+${((latestPop.totalPopulation - prevPop.totalPopulation) / 1000).toFixed(1)}k)`
                    : ''}
                </div>
                <div>
                  {citizenShare}% Citizens • {nonResShare}% Non-Residents
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-[#243324]/60 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Resident Median Age ({latestPop?.year})
                </span>
                <HeartPulse className="w-4 h-4 text-amber-700" />
              </div>
              <div className="text-3xl sm:text-4xl font-serif text-[#243324]">
                {latestPop?.medianAgeResident ? `${latestPop.medianAgeResident.toFixed(1)} yrs` : 'N/A'}
              </div>
              <div className="mt-2 text-xs text-[#243324]/70 space-y-0.5">
                <div className="font-medium text-amber-800">
                  {medianAgeDelta2000 ? `+${medianAgeDelta2000} yrs since 2000` : ''}
                </div>
                <div>
                  Citizens: {latestPop?.medianAgeCitizen ? `${latestPop.medianAgeCitizen.toFixed(1)} yrs` : 'N/A'}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-[#243324]/60 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Seniors Aged 65+ ({latestElderly?.year})
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                  UN Super-Aged: 21%
                </span>
              </div>
              <div className="text-3xl sm:text-4xl font-serif text-[#243324]">
                {latestElderly?.elderlyPct65Plus !== null ? `${latestElderly.elderlyPct65Plus.toFixed(1)}%` : 'N/A'}
              </div>
              <div className="mt-2 text-xs text-[#243324]/70 space-y-0.5">
                <div className="font-medium text-rose-700">
                  Support ratio: {latestPop?.oldAgeSupportRatio20_64 ?? 'N/A'} working adults / senior
                </div>
                <div>
                  {latestAlone?.elderlyLivingAloneCount
                    ? `${(latestAlone.elderlyLivingAloneCount / 1000).toFixed(1)}k seniors living alone (${latestAlone.year})`
                    : 'Approaching UN super-aged threshold'}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-[#243324]/60 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider">
                  Life Expectancy ({latestLifeExp?.year})
                </span>
                <span className="text-[10px] font-mono text-[#243324]/55">At Birth</span>
              </div>
              <div className="text-3xl sm:text-4xl font-serif text-[#243324]">
                {latestLifeExp?.lifeExpTotal ? `${latestLifeExp.lifeExpTotal.toFixed(1)} yrs` : 'N/A'}
              </div>
              <div className="mt-2 text-xs text-[#243324]/70 space-y-0.5">
                <div className="font-medium text-emerald-700">
                  Female {latestLifeExp?.lifeExpFemale?.toFixed(1)}y • Male {latestLifeExp?.lifeExpMale?.toFixed(1)}y
                </div>
                <div>
                  At age 65: +{latestLifeExp?.lifeExpAt65Total?.toFixed(1)} yrs remaining
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Section 1: Interactive Animated Population Pyramid */}
        <Card className="bg-white border-[#243324]/10 shadow-sm">
          <CardHeader className="pb-4 border-b border-[#243324]/5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-2xl text-[#243324]">
                  Interactive Population Pyramid ({pyramidYear})
                </CardTitle>
                <CardDescription className="text-sm sm:text-base text-[#243324]/70 mt-1">
                  Watch Singapore shift from a young expanding base in 1960 to a constrictive ageing urn in {maxPyrYear}.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5 bg-[#243324]/5 p-1 rounded-xl w-fit">
                {(Object.keys(ETHNIC_LABELS) as EthnicGroupKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEthnicGroup(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      ethnicGroup === key
                        ? 'bg-[#243324] text-[#FBF9F5]'
                        : 'text-[#243324]/70 hover:text-[#243324]'
                    }`}
                  >
                    {ETHNIC_LABELS[key]}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {/* Scrubber & Cohort Pills */}
            <div className="flex flex-col md:flex-row items-center gap-5 bg-[#FBF9F5] p-4 rounded-xl border border-[#243324]/10">
              <div className="flex items-center gap-3 w-full md:flex-1">
                <button
                  type="button"
                  onClick={() => {
                    if (pyramidYear >= maxPyrYear && !isPlaying) setPyramidYear(minPyrYear);
                    setIsPlaying((p) => !p);
                  }}
                  className="p-2.5 rounded-full bg-[#243324] text-[#FBF9F5] hover:bg-[#3B4D36] transition-colors flex-shrink-0"
                  aria-label={isPlaying ? 'Pause population pyramid animation' : 'Play population pyramid animation'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <div className="font-serif text-3xl font-bold text-[#243324] w-20 text-center">
                  {pyramidYear}
                </div>
                <div className="flex-1">
                  <input
                    type="range"
                    min={minPyrYear}
                    max={maxPyrYear}
                    value={pyramidYear}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setPyramidYear(Number(e.target.value));
                    }}
                    className="w-full h-2 bg-[#243324]/20 rounded-lg appearance-none cursor-pointer accent-[#243324]"
                    aria-label="Select population pyramid year"
                  />
                  <div className="flex justify-between text-[11px] text-[#243324]/55 font-mono mt-1">
                    <span>{minPyrYear}</span>
                    <span>1980</span>
                    <span>2000</span>
                    <span>{maxPyrYear}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 w-full md:w-auto text-center">
                <div className="px-3 py-2 rounded-lg bg-white border border-[#243324]/10">
                  <div className="text-[10px] uppercase tracking-wider text-[#243324]/55">Youth 0–14</div>
                  <div className="font-mono font-semibold text-sm text-emerald-700">{cohortSummary.youthPct}%</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-white border border-[#243324]/10">
                  <div className="text-[10px] uppercase tracking-wider text-[#243324]/55">Working 15–64</div>
                  <div className="font-mono font-semibold text-sm text-[#243324]">{cohortSummary.workingPct}%</div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-white border border-[#243324]/10">
                  <div className="text-[10px] uppercase tracking-wider text-[#243324]/55">Seniors 65+</div>
                  <div className="font-mono font-semibold text-sm text-rose-700">{cohortSummary.seniorsPct}%</div>
                </div>
              </div>
            </div>

            {/* Diverging Bar Pyramid */}
            <div className="h-[460px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={pyramidChartData}
                  layout="vertical"
                  stackOffset="sign"
                  margin={{ top: 10, right: 24, left: 16, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#243324" opacity={0.1} />
                  <XAxis
                    type="number"
                    domain={[-pyramidMaxVal, pyramidMaxVal]}
                    tickFormatter={(v: number) => {
                      const abs = Math.abs(v);
                      return abs >= 1000 ? `${Math.round(abs / 1000)}k` : String(abs);
                    }}
                    tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="ageGroup"
                    width={62}
                    tick={{ fill: '#243324', opacity: 0.85, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine x={0} stroke="#243324" strokeOpacity={0.35} />
                  <RechartsTooltip
                    cursor={{ fill: 'rgba(36, 51, 36, 0.06)' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload as { male: number; female: number };
                      const bandTotal = row.male + row.female;
                      return (
                        <div className="bg-[#FBF9F5] border border-[#243324]/15 rounded-lg p-3 shadow-lg text-xs space-y-1">
                          <div className="font-serif font-semibold text-sm text-[#243324] border-b border-[#243324]/10 pb-1">
                            Age {label} ({pyramidYear})
                          </div>
                          <div className="flex justify-between gap-4 text-[#2b5b84] font-medium">
                            <span>Male:</span>
                            <span className="font-mono">{row.male.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-[#b84a39] font-medium">
                            <span>Female:</span>
                            <span className="font-mono">{row.female.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-[#243324] font-semibold pt-1 border-t border-[#243324]/10">
                            <span>Cohort Total:</span>
                            <span className="font-mono">{bandTotal.toLocaleString()}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    formatter={(val) => (val === 'maleNeg' ? 'Male Residents' : 'Female Residents')}
                  />
                  <Bar dataKey="maleNeg" name="maleNeg" stackId="stack" fill="#3b6998" radius={[3, 0, 0, 3]} isAnimationActive={false} />
                  <Bar dataKey="female" name="female" stackId="stack" fill="#c45d4a" radius={[0, 3, 3, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center justify-between text-xs text-[#243324]/60">
              <span>
                Total ({ETHNIC_LABELS[ethnicGroup]}, {pyramidYear}):{' '}
                <strong className="font-mono text-[#243324]">{cohortSummary.total.toLocaleString()}</strong> residents
              </span>
              <span>Fixed axis scale across years highlights both cohort growth &amp; structural ageing</span>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Population Composition Stacked Area */}
        <Card className="bg-white border-[#243324]/10 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="font-serif text-2xl text-[#243324]">
              Population Composition: Citizens, PRs &amp; Non-Residents
            </CardTitle>
            <CardDescription className="text-sm sm:text-base text-[#243324]/70">
              Breakdown of Singapore&apos;s total population by residential status, with major macro shock markers.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[380px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={compositionSeries} margin={{ top: 20, right: 24, left: 12, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                  <XAxis dataKey="year" tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => `${(v / 1_000_000).toFixed(1)}M`}
                  />
                  <RechartsTooltip
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as {
                        totalPopulation: number;
                        citizenPopulation: number;
                        prPopulation: number;
                        nonResidentPopulation: number;
                      };
                      return (
                        <div className="bg-[#FBF9F5] border border-[#243324]/15 rounded-lg p-3 shadow-lg text-xs space-y-1.5">
                          <div className="font-serif font-semibold text-sm text-[#243324] border-b border-[#243324]/10 pb-1">
                            {label} • Total: {(pt.totalPopulation / 1_000_000).toFixed(2)}M
                          </div>
                          <div className="flex justify-between gap-4 text-[#243324]">
                            <span>Singapore Citizens</span>
                            <span className="font-mono font-semibold">{(pt.citizenPopulation / 1_000_000).toFixed(2)}M</span>
                          </div>
                          <div className="flex justify-between gap-4 text-[#3b6998]">
                            <span>Permanent Residents</span>
                            <span className="font-mono font-semibold">{(pt.prPopulation / 1_000).toFixed(0)}k</span>
                          </div>
                          <div className="flex justify-between gap-4 text-[#b86b35]">
                            <span>Non-Residents</span>
                            <span className="font-mono font-semibold">{(pt.nonResidentPopulation / 1_000_000).toFixed(2)}M</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '12px' }} />
                  {MILESTONES.filter((m) =>
                    compositionSeries.some((d) => d.year === m.year)
                  ).map((m) => (
                    <ReferenceLine
                      key={m.year}
                      x={m.year}
                      stroke="#243324"
                      strokeDasharray="3 3"
                      strokeOpacity={0.35}
                      label={{ value: m.label, position: 'insideTopRight', fill: '#243324', fontSize: 10, opacity: 0.7 }}
                    />
                  ))}
                  <Area type="monotone" dataKey="citizenPopulation" name="Singapore Citizens" stackId="pop" stroke="#243324" fill="#243324" fillOpacity={0.8} />
                  <Area type="monotone" dataKey="prPopulation" name="Permanent Residents" stackId="pop" stroke="#3b6998" fill="#3b6998" fillOpacity={0.75} />
                  <Area type="monotone" dataKey="nonResidentPopulation" name="Non-Residents" stackId="pop" stroke="#d98a4e" fill="#d98a4e" fillOpacity={0.75} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Synchronized Ageing & Support Ratio */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-xl sm:text-2xl text-[#243324]">
                The Road to a &ldquo;Super-Aged&rdquo; Society
              </CardTitle>
              <CardDescription className="text-sm text-[#243324]/70">
                Share of residents aged 65–74 and 75+ vs. UN Aged (14%) and Super-Aged (21%) thresholds.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ageingSeries} syncId="ageingSync" margin={{ top: 16, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={[0, 25]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36,51,36,0.15)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)}%`, String(name)]}
                    />
                    <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                    <ReferenceLine
                      y={14}
                      stroke="#d97706"
                      strokeDasharray="4 4"
                      label={{ value: 'Aged (14%)', position: 'insideTopLeft', fill: '#b45309', fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={21}
                      stroke="#be123c"
                      strokeDasharray="4 4"
                      label={{ value: 'Super-Aged (21%)', position: 'insideTopLeft', fill: '#be123c', fontSize: 10 }}
                    />
                    <Area type="monotone" dataKey="elderlyPct65_74" name="Aged 65–74 (%)" stackId="eld" stroke="#d98a4e" fill="#e5c687" fillOpacity={0.85} />
                    <Area type="monotone" dataKey="elderlyPct75Plus" name="Aged 75+ (%)" stackId="eld" stroke="#a83c2b" fill="#c45d4a" fillOpacity={0.85} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {latestEldLabour?.elderlyLabourForcePct !== null && (
                <div className="mt-3 pt-3 border-t border-[#243324]/10 flex flex-wrap justify-between gap-2 text-xs text-[#243324]/70">
                  <span>
                    Seniors (65+) in labour force ({latestEldLabour.year}):{' '}
                    <strong className="text-[#243324] font-mono">{latestEldLabour.elderlyLabourForcePct}%</strong>
                  </span>
                  <span>
                    Living alone ({latestAlone?.year}):{' '}
                    <strong className="text-[#243324] font-mono">{latestAlone?.elderlyLivingAlonePct}%</strong>
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-xl sm:text-2xl text-[#243324]">
                Old-Age Support Ratio
              </CardTitle>
              <CardDescription className="text-sm text-[#243324]/70">
                Working-age residents &amp; citizens (aged 20–64) per senior aged 65+. Lower means fewer workers supporting each retiree.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={supportSeries} syncId="ageingSync" margin={{ top: 16, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={[0, 'auto']}
                      tickFormatter={(v: number) => `${v}x`}
                      tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36,51,36,0.15)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)} workers / senior`, String(name)]}
                    />
                    <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                    <Line type="monotone" dataKey="oldAgeSupportRatio20_64" name="Residents (20–64 / 65+)" stroke="#243324" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="oldAgeSupportRatioCitizen20_64" name="Citizens (20–64 / 65+)" stroke="#b84a39" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-[#243324]/10 text-xs text-[#243324]/70">
                In 2000, there were <strong className="font-mono text-[#243324]">{year2000?.oldAgeSupportRatio20_64 ?? '9.0'}</strong> working-age residents per senior; today it is{' '}
                <strong className="font-mono text-rose-700">{latestPop?.oldAgeSupportRatio20_64 ?? '3.2'}</strong>.
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Section 4: Life Expectancy & Ethnic Composition */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-xl sm:text-2xl text-[#243324]">
                Life Expectancy at Birth (Male vs. Female)
              </CardTitle>
              <CardDescription className="text-sm text-[#243324]/70">
                Singapore residents rank among the world&apos;s longest-lived populations, with a persistent ~4.2-year gender longevity gap.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lifeExpSeries} margin={{ top: 16, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={['auto', 'auto']}
                      tickFormatter={(v: number) => `${v}y`}
                      tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36,51,36,0.15)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)} yrs`, String(name)]}
                    />
                    <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                    <Line type="monotone" dataKey="lifeExpFemale" name="Female" stroke="#c45d4a" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" dataKey="lifeExpTotal" name="Total Residents" stroke="#243324" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                    <Line type="monotone" dataKey="lifeExpMale" name="Male" stroke="#3b6998" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="font-serif text-xl sm:text-2xl text-[#243324]">
                Resident Ethnic Composition Over Time
              </CardTitle>
              <CardDescription className="text-sm text-[#243324]/70">
                Percentage share of Chinese, Malay, Indian, and Other resident communities since 1960.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.ethnicShareSeries.filter((d) =>
                      timeRange === 'all'
                        ? true
                        : timeRange === 'since1980'
                        ? d.year >= 1980
                        : timeRange === 'since2000'
                        ? d.year >= 2000
                        : d.year >= data.latestYear - 15
                    )}
                    margin={{ top: 16, right: 20, left: 0, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={(v: number) => `${v}%`}
                      tick={{ fill: '#243324', opacity: 0.7, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <RechartsTooltip
                      contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36,51,36,0.15)', borderRadius: '8px', fontSize: '12px' }}
                      formatter={(val: unknown, name: unknown) => [`${Number(val).toFixed(1)}%`, String(name)]}
                    />
                    <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                    <Area type="monotone" dataKey="chinesePct" name="Chinese" stackId="eth" stroke="#3B4D36" fill="#3B4D36" fillOpacity={0.78} />
                    <Area type="monotone" dataKey="malaysPct" name="Malays" stackId="eth" stroke="#5b8e7d" fill="#5b8e7d" fillOpacity={0.82} />
                    <Area type="monotone" dataKey="indiansPct" name="Indians" stackId="eth" stroke="#d98a4e" fill="#d98a4e" fillOpacity={0.85} />
                    <Area type="monotone" dataKey="othersPct" name="Others" stackId="eth" stroke="#7c6f9c" fill="#7c6f9c" fillOpacity={0.85} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Section 5: Spatial Demographic Atlas (GHS 2025) */}
        {data.planningAreas.length > 0 && (
          <Card className="bg-white border-[#243324]/10 shadow-sm">
            <CardHeader className="pb-4 border-b border-[#243324]/5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-800 mb-1">
                <MapPin className="w-3.5 h-3.5" />
                General Household Survey 2025 • Spatial Breakdown
              </div>
              <CardTitle className="font-serif text-2xl text-[#243324]">
                Singapore Planning Area Demographic Atlas
              </CardTitle>
              <CardDescription className="text-sm sm:text-base text-[#243324]/70">
                Compare ageing concentrations, total resident population, and estimated median age across Singapore&apos;s URA planning areas.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <PopulationAtlasMap planningAreas={data.planningAreas} />
            </CardContent>
          </Card>
        )}

        {/* Section 6: Historical Data Table */}
        <Card className="bg-white border-[#243324]/10 shadow-sm">
          <CardHeader className="pb-4 border-b border-[#243324]/5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="font-serif text-xl text-[#243324]">
                  Annual Population Ledger
                </CardTitle>
                <CardDescription>
                  Complete SingStat annual demographic indicators ({tableRows.length} years)
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#243324]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Filter year..."
                    className="pl-9 pr-3 py-1.5 text-sm rounded-lg border border-[#243324]/15 bg-[#FBF9F5] focus:outline-none focus:ring-2 focus:ring-[#3B4D36]/20 w-36"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSortDesc((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#243324]/15 bg-white hover:bg-[#FBF9F5]"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  {sortDesc ? 'Newest' : 'Oldest'}
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[420px]">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FBF9F5] text-xs uppercase tracking-wider text-[#243324]/65 sticky top-0 border-b border-[#243324]/10">
                <tr>
                  <th className="px-4 py-3">Year</th>
                  <th className="px-4 py-3 text-right">Total Pop.</th>
                  <th className="px-4 py-3 text-right">Citizens</th>
                  <th className="px-4 py-3 text-right">PRs</th>
                  <th className="px-4 py-3 text-right">Non-Residents</th>
                  <th className="px-4 py-3 text-right">Median Age</th>
                  <th className="px-4 py-3 text-right">65+ Share</th>
                  <th className="px-4 py-3 text-right">Support Ratio</th>
                  <th className="px-4 py-3 text-right">Life Exp.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#243324]/5 font-mono text-xs">
                {tableRows.map((r) => (
                  <tr key={r.year} className="hover:bg-[#E8DCC4]/20 transition-colors">
                    <td className="px-4 py-2.5 font-semibold text-[#243324]">{r.year}</td>
                    <td className="px-4 py-2.5 text-right">{r.totalPopulation?.toLocaleString() ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.citizenPopulation?.toLocaleString() ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.prPopulation?.toLocaleString() ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.nonResidentPopulation?.toLocaleString() ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.medianAgeResident !== null ? `${r.medianAgeResident.toFixed(1)}y` : '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.elderlyPct65Plus !== null ? `${r.elderlyPct65Plus.toFixed(1)}%` : '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.oldAgeSupportRatio20_64 !== null ? `${r.oldAgeSupportRatio20_64.toFixed(1)}x` : '—'}</td>
                    <td className="px-4 py-2.5 text-right">{r.lifeExpTotal !== null ? `${r.lifeExpTotal.toFixed(1)}y` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

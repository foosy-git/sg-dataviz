'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Car, TrendingUp, Download } from 'lucide-react';
import DashboardNav from '@/components/ui/DashboardNav';
import DataSourcePopover from '@/components/ui/DataSourcePopover';
import { DATA_SOURCES } from '@/lib/dataSourceConfig';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, Cell, ReferenceLine
} from 'recharts';

const CATEGORIES = ['Category A', 'Category B', 'Category C', 'Category D', 'Category E'] as const;
const COLORS: Record<string, string> = {
  'Category A': '#3b82f6',
  'Category B': '#ef4444',
  'Category C': '#f59e0b',
  'Category D': '#10b981',
  'Category E': '#8b5cf6',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function COEDashboard({ initialData }: { initialData: any[] }) {
  const [range, setRange] = useState<'2y' | '5y' | '10y' | 'all'>('5y');
  const [heatCategory, setHeatCategory] = useState<'all' | string>('all');

  // Pivot data for Line Chart (Premium & per-category Bidding Heat over time)
  const premiumTrendData = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const map = new Map<string, any>();

    initialData.forEach(d => {
      if (!map.has(d.formattedDate)) {
        map.set(d.formattedDate, {
          formattedDate: d.formattedDate,
          year: Number(String(d.month || '').substring(0, 4)),
          total_quota: 0,
          total_bids: 0,
        });
      }
      const entry = map.get(d.formattedDate);
      entry[d.vehicle_class] = d.premium;
      entry[`${d.vehicle_class}_quota`] = d.quota;
      entry[`${d.vehicle_class}_bids`] = d.bids_received;
      entry[`${d.vehicle_class}_heat`] = d.quota > 0 ? Number((d.bids_received / d.quota).toFixed(2)) : 0;

      entry.total_quota += d.quota;
      entry.total_bids += d.bids_received;
    });

    return Array.from(map.values()).map(entry => ({
      ...entry,
      bidding_heat: entry.total_quota > 0 ? Number((entry.total_bids / entry.total_quota).toFixed(2)) : 0,
    }));
  }, [initialData]);

  const latestYear = premiumTrendData[premiumTrendData.length - 1]?.year || new Date().getFullYear();

  const filteredTrendData = useMemo(() => {
    if (range === 'all') return premiumTrendData;
    const yearsBack = range === '2y' ? 2 : range === '5y' ? 5 : 10;
    const minYear = latestYear - yearsBack;
    return premiumTrendData.filter((d) => d.year >= minYear);
  }, [premiumTrendData, range, latestYear]);

  // Yearly Supply Cycle with partial-year YTD detection (24 bidding rounds = full year)
  const yearlySupplyData = useMemo(() => {
    const map = new Map<string, { year: string; total_quota: number; rounds: Set<string> }>();
    initialData.forEach(d => {
      const year = String(d.month || '').substring(0, 4);
      if (!year) return;
      if (!map.has(year)) map.set(year, { year, total_quota: 0, rounds: new Set() });
      const entry = map.get(year)!;
      entry.total_quota += d.quota;
      entry.rounds.add(d.formattedDate);
    });
    const list = Array.from(map.values()).sort((a, b) => Number(a.year) - Number(b.year));
    const maxYr = list[list.length - 1]?.year;
    return list.map(entry => ({
      year: entry.year,
      total_quota: entry.total_quota,
      roundCount: entry.rounds.size,
      isPartial: entry.year === maxYr && entry.rounds.size < 22,
    }));
  }, [initialData]);

  const latestSupply = yearlySupplyData[yearlySupplyData.length - 1];
  const latestBiddingDate = premiumTrendData[premiumTrendData.length - 1]?.formattedDate;
  const latestData = premiumTrendData[premiumTrendData.length - 1] || {};
  const previousData = premiumTrendData[premiumTrendData.length - 2] || {};

  const calculateChange = (current: number, previous: number) => {
    if (!current || !previous) return 0;
    return current - previous;
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const formatCurrency = (val: any) => (val !== undefined && val !== null ? `$${Number(val).toLocaleString()}` : 'N/A');

  const handleExportCSV = () => {
    const headers = ['Bidding Exercise', 'Category A', 'Category B', 'Category C', 'Category D', 'Category E', 'Total Quota', 'Total Bids', 'Oversubscription Ratio'];
    const rows = premiumTrendData.map((d) => [
      d.formattedDate,
      d['Category A'] ?? '',
      d['Category B'] ?? '',
      d['Category C'] ?? '',
      d['Category D'] ?? '',
      d['Category E'] ?? '',
      d.total_quota,
      d.total_bids,
      d.bidding_heat,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'singapore_coe_bidding_results.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const heatDataKey = heatCategory === 'all' ? 'bidding_heat' : `${heatCategory}_heat`;
  const heatStroke = heatCategory === 'all' ? '#ef4444' : COLORS[heatCategory] || '#ef4444';

  return (
    <div className="min-h-screen bg-[#FBF9F5] pb-12">
      {/* Standardized Navbar */}
      <header className="sticky top-0 z-50 w-full border-b border-[#243324]/10 bg-[#FBF9F5]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#243324]/60 hover:text-[#243324] transition-colors py-1.5 px-3 rounded-md shadow-sm border border-[#243324]/5 bg-white/50">
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Portal</span>
            </Link>
            <div className="h-6 w-px bg-[#243324]/10 hidden md:block" />
            <div className="flex items-center gap-2">
              <div className="bg-[#243324] text-[#FBF9F5] p-1.5 rounded-lg shadow-sm">
                <Car className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-serif tracking-tight text-[#243324] hidden md:block">
                COE Bidding Analytics
              </h1>
            </div>
          </div>
          <DashboardNav />
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">

        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-3.5 mb-4 flex-wrap">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-serif text-[#243324] tracking-tight">
                Certificate of Entitlement (COE)
              </h1>
              <DataSourcePopover source={DATA_SOURCES.coe} />
            </div>
            <p className="text-lg text-[#243324]/70 max-w-2xl font-light">
              Track COE premium trends, quota supply, and bidding demand across all vehicle categories in Singapore.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="inline-flex bg-[#243324]/5 p-1 rounded-lg">
              {([
                ['2y', '2Y'],
                ['5y', '5Y'],
                ['10y', '10Y'],
                ['all', 'All'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRange(key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    range === key ? 'bg-[#243324] text-[#FBF9F5]' : 'text-[#243324]/70 hover:text-[#243324]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#243324] text-[#FBF9F5] hover:bg-[#3B4D36] transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Top Metrics Cards */}
        <h2 className="text-lg font-serif mb-4 text-[#243324] border-b border-[#243324]/10 pb-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <span>Latest Results: {latestBiddingDate}</span>
          <span className="text-sm font-sans text-[#243324]/60 font-normal">Showing passenger &amp; open categories. C &amp; D are commercial &amp; motorcycles.</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 mb-12">
          {['Category A', 'Category B', 'Category E'].map(cat => {
            const current = latestData[cat];
            const change = calculateChange(current, previousData[cat]);
            const isUp = change > 0;
            return (
              <Card key={cat} className="bg-white border-[#243324]/5 shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-2 text-[#243324]/60">
                    <TrendingUp className="w-4 h-4" />
                    <span className="text-xs font-semibold uppercase tracking-wider">{cat} Premium</span>
                  </div>
                  <div className="text-3xl font-serif text-[#243324] mb-2">
                    {formatCurrency(current)}
                  </div>
                  <div className={`text-sm font-medium flex items-center gap-1 ${isUp ? 'text-red-600' : 'text-green-600'}`}>
                    {isUp ? '▲' : '▼'} {formatCurrency(Math.abs(change))} from previous bid
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-8">
          {/* COE Premiums Trend */}
          <Card className="bg-white border-[#243324]/5 shadow-sm overflow-hidden flex flex-col">
            <CardHeader className="border-b border-[#243324]/5 bg-gray-50/50 pb-4">
              <CardTitle className="font-serif text-xl">COE Premium Historical Trends</CardTitle>
              <CardDescription>Bidding prices across all vehicle categories ({range === 'all' ? '2010 – Present' : `Last ${range.toUpperCase()}`})</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div style={{ height: 460, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredTrendData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#24332410" />
                    <XAxis 
                      dataKey="formattedDate" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                      minTickGap={50}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                      tickFormatter={(v) => `$${(v/1000)}k`}
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any) => formatCurrency(value)}
                    />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    
                    {CATEGORIES.map(cat => (
                      <Line 
                        key={cat}
                        type="monotone" 
                        dataKey={cat} 
                        stroke={COLORS[cat]} 
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
          
          {/* Bidding Heat with Category Switcher */}
          <Card className="bg-white border-[#243324]/5 shadow-sm overflow-hidden flex flex-col">
            <CardHeader className="border-b border-[#243324]/5 bg-gray-50/50 pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="font-serif text-xl">Bidding Heat (Oversubscription Rate)</CardTitle>
                  <CardDescription>Ratio of Bids Received vs. Quota Available per bidding exercise</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1 bg-[#243324]/5 p-1 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setHeatCategory('all')}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      heatCategory === 'all' ? 'bg-[#243324] text-[#FBF9F5]' : 'text-[#243324]/70 hover:text-[#243324]'
                    }`}
                  >
                    All
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setHeatCategory(cat)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                        heatCategory === cat ? 'bg-[#243324] text-[#FBF9F5]' : 'text-[#243324]/70 hover:text-[#243324]'
                      }`}
                    >
                      {cat.replace('Category ', 'Cat ')}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div style={{ height: 380, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredTrendData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#24332410" />
                    <XAxis 
                      dataKey="formattedDate" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                      minTickGap={50}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                      tickFormatter={(v) => `${v}x`}
                    />
                    <ReferenceLine y={1} stroke="#243324" strokeDasharray="3 3" strokeOpacity={0.35} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      formatter={(value: any) => `${value}x Oversubscribed`}
                    />
                    <Line 
                      type="monotone" 
                      dataKey={heatDataKey} 
                      stroke={heatStroke} 
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 6 }}
                      name={heatCategory === 'all' ? 'All Categories Oversubscription' : `${heatCategory} Oversubscription`}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="text-center text-xs text-[#243324]/50 mt-2">
                A value of 2.0x means there were twice as many bids as COEs available.
              </div>
            </CardContent>
          </Card>

          {/* 10-Year Supply Cycle with YTD Partial-Year Distinction */}
          <Card className="bg-white border-[#243324]/5 shadow-sm overflow-hidden flex flex-col">
            <CardHeader className="border-b border-[#243324]/5 bg-gray-50/50 pb-4">
              <CardTitle className="font-serif text-xl">The 10-Year Supply Cycle</CardTitle>
              <CardDescription>
                Total COE quota volume released per year
                {latestSupply?.isPartial ? ` (${latestSupply.year} is Year-to-Date • ${latestSupply.roundCount} bidding rounds)` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div style={{ height: 400, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearlySupplyData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#24332410" />
                    <XAxis 
                      dataKey="year" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#24332480' }} 
                      tickFormatter={(v) => `${(v/1000).toFixed(0)}k`}
                    />
                    <Tooltip 
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0].payload as { total_quota: number; isPartial: boolean; roundCount: number };
                        return (
                          <div className="bg-[#FBF9F5] border border-[#243324]/15 rounded-lg p-3 shadow-md text-xs space-y-1">
                            <div className="font-serif font-semibold text-sm text-[#243324]">
                              {label} {row.isPartial ? `(Year-to-Date • ${row.roundCount} rounds)` : ''}
                            </div>
                            <div>Total Quota: <strong className="font-mono">{row.total_quota.toLocaleString()}</strong></div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="total_quota" radius={[4, 4, 0, 0]} name="Total Quota">
                      {yearlySupplyData.map((entry) => (
                        <Cell
                          key={entry.year}
                          fill={entry.isPartial ? '#93c5fd' : '#3b82f6'}
                          fillOpacity={entry.isPartial ? 0.55 : 0.9}
                          stroke={entry.isPartial ? '#2563eb' : 'none'}
                          strokeWidth={entry.isPartial ? 2 : 0}
                          strokeDasharray={entry.isPartial ? '4 4' : undefined}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="text-center text-xs text-[#243324]/55 mt-2">
                Notice the sharp trough in supply in 2023 coinciding with record COE premiums, compared to the 2017 peak.
                {latestSupply?.isPartial && ' Dashed bar indicates incomplete Year-to-Date volume.'}
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}

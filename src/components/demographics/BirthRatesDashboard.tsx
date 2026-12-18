'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import Link from 'next/link';
import { ArrowLeft, Baby, Download } from 'lucide-react';
import DashboardNav from '@/components/ui/DashboardNav';
import DataSourcePopover from '@/components/ui/DataSourcePopover';
import { DATA_SOURCES } from '@/lib/dataSourceConfig';

interface BirthRatesDashboardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
}

const POLICY_MILESTONES = [
  { year: '1966', label: 'Stop at Two' },
  { year: '1987', label: 'Have 3 or More' },
  { year: '2001', label: 'Baby Bonus' },
];

export default function BirthRatesDashboard({ data }: BirthRatesDashboardProps) {
  const [timeRange, setTimeRange] = useState<string>('all');
  const [marriageChartMode, setMarriageChartMode] = useState<'scatter' | 'dual'>('scatter');
  
  // Filter data based on time range
  const filteredData = useMemo(() => {
    return data.filter(d => {
      const year = parseInt(d.year, 10);
      if (timeRange === 'all') return true;
      if (timeRange === 'last10') return year >= new Date().getFullYear() - 10;
      if (timeRange === 'last20') return year >= new Date().getFullYear() - 20;
      if (timeRange === 'since2000') return year >= 2000;
      return true;
    });
  }, [data, timeRange]);

  // Connected scatterplot data: Bride Median Marriage Age vs TFR (eliminates dual-axis scale distortion)
  const scatterCorrelationData = useMemo(() => {
    return filteredData
      .filter(
        (d) =>
          d['Marriage Age - Resident Brides'] !== null &&
          d['Marriage Age - Resident Brides'] !== undefined &&
          d['Total Fertility Rate (TFR)'] !== null &&
          d['Total Fertility Rate (TFR)'] !== undefined
      )
      .map((d) => ({
        year: d.year,
        brideAge: Number(d['Marriage Age - Resident Brides']),
        groomAge: d['Marriage Age - Resident Grooms'] ? Number(d['Marriage Age - Resident Grooms']) : null,
        tfr: Number(d['Total Fertility Rate (TFR)']),
      }));
  }, [filteredData]);

  // Find the latest year that actually has a TFR value
  const latestTfrData = [...data].reverse().find(d => d['Total Fertility Rate (TFR)'] !== null && d['Total Fertility Rate (TFR)'] !== undefined) || {};
  const tfr = latestTfrData['Total Fertility Rate (TFR)'];

  const handleExportCSV = () => {
    const headers = ['Year', 'Total Fertility Rate', 'Chinese TFR', 'Malays TFR', 'Indians TFR', 'Median Age Brides', 'Median Age Grooms'];
    const rows = data.map((d) => [
      d.year,
      d['Total Fertility Rate (TFR)'] ?? '',
      d.Chinese ?? '',
      d.Malays ?? '',
      d.Indians ?? '',
      d['Marriage Age - Resident Brides'] ?? '',
      d['Marriage Age - Resident Grooms'] ?? '',
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', 'singapore_fertility_and_marriage_rates.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] pb-20">
      <header className="sticky top-0 z-50 bg-[#FBF9F5]/80 backdrop-blur-md border-b border-[#243324]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-4">
              <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-[#243324]/60 hover:text-[#243324] transition-colors py-1.5 px-3 rounded-md shadow-sm border border-[#243324]/5 bg-white/50">
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back to Portal</span>
              </Link>
              <div className="h-6 w-px bg-[#243324]/10 hidden md:block" />
              <div className="flex items-center gap-2">
                <Baby className="w-5 h-5" />
                <span className="font-serif text-xl font-medium">Birth Rates &amp; Fertility</span>
              </div>
            </div>
            <DashboardNav />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-12"
        >
          <div className="inline-block px-3 py-1 mb-4 rounded-full bg-[#E8DCC4]/50 border border-[#243324]/10 text-sm font-sans font-medium text-[#243324]">
            Demographics
          </div>
          <div className="flex items-center gap-3.5 mb-4 sm:mb-6 flex-wrap">
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-serif text-[#243324] tracking-tight leading-tight">
              Birth Rates &amp; Fertility
            </h1>
            <DataSourcePopover source={DATA_SOURCES.birthRates} />
          </div>
          <p className="text-lg md:text-xl text-[#243324]/70 max-w-2xl font-sans leading-relaxed">
            Analyze Singapore&apos;s Total Fertility Rate (TFR), ethnic breakdowns, and marriage ages from 1960 to present.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card className="bg-[#E8DCC4]/30 border-none shadow-sm">
            <CardContent className="p-6">
              <p className="text-sm font-semibold text-[#243324]/60 uppercase tracking-wider mb-2 font-sans">Latest TFR ({latestTfrData.year || 'N.A.'})</p>
              <p className="text-4xl font-serif text-[#243324]">{tfr !== undefined && tfr !== null ? Number(tfr).toFixed(2) : 'N.A.'}</p>
              <p className="text-sm mt-2 text-[#243324]/70">Replacement level is 2.10</p>
            </CardContent>
          </Card>
          
          <Card className="bg-[#E8DCC4]/30 border-none shadow-sm md:col-span-2">
            <CardContent className="p-6 flex flex-col justify-center h-full">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#243324]/60 uppercase tracking-wider mb-2 font-sans">Time Range &amp; Export</p>
                  <p className="text-sm text-[#243324]/70">Adjust the timeline or download the historical CSV</p>
                </div>
                <div className="flex items-center gap-2.5">
                  <Select value={timeRange} onValueChange={(val) => val && setTimeRange(val)}>
                    <SelectTrigger className="w-[180px] bg-white">
                      <SelectValue placeholder="Select timeframe">
                        {timeRange === 'all' ? '1960 - Present' : timeRange === 'since2000' ? '2000 - Present' : timeRange === 'last20' ? 'Last 20 Years' : timeRange === 'last10' ? 'Last 10 Years' : 'Select timeframe'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">1960 - Present</SelectItem>
                      <SelectItem value="since2000">2000 - Present</SelectItem>
                      <SelectItem value="last20">Last 20 Years</SelectItem>
                      <SelectItem value="last10">Last 10 Years</SelectItem>
                    </SelectContent>
                  </Select>
                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-[#243324] text-[#FBF9F5] hover:bg-[#3B4D36] transition-colors shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">CSV</span>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-8">
          
          {/* TFR Overview */}
          <Card className="shadow-sm border-[#243324]/10 bg-white/60 backdrop-blur-md">
            <CardHeader>
              <CardTitle className="font-serif text-2xl text-[#243324]">Total Fertility Rate (TFR)</CardTitle>
              <CardDescription className="text-base text-[#243324]/70 font-sans">
                Average live-births per female during reproductive years, annotated with major Singapore population policy milestones.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredData} margin={{ top: 24, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dy={10} />
                    <YAxis stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dx={-10} domain={[0, 'auto']} />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36, 51, 36, 0.1)', borderRadius: '8px', color: '#243324', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} itemStyle={{ color: '#243324' }} />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    <ReferenceLine
                      y={2.1}
                      stroke="#E85D04"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      label={{ value: 'Replacement Level (2.1)', position: 'insideTopRight', fill: '#c2410c', fontSize: 11, fontWeight: 600 }}
                    />
                    {POLICY_MILESTONES.filter((m) => filteredData.some((d) => String(d.year) === m.year)).map((m) => (
                      <ReferenceLine
                        key={m.year}
                        x={m.year}
                        stroke="#243324"
                        strokeDasharray="3 3"
                        strokeOpacity={0.3}
                        label={{ value: `${m.year}: ${m.label}`, position: 'insideTopLeft', fill: '#243324', fontSize: 10, opacity: 0.75 }}
                      />
                    ))}
                    <Line type="monotone" name="Total Fertility Rate" dataKey="Total Fertility Rate (TFR)" stroke="#3B4D36" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: "#E8DCC4", stroke: "#3B4D36", strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Marriage Age vs Fertility: Connected Scatterplot OR Dual-Axis Timeline */}
          <Card className="shadow-sm border-[#243324]/10 bg-white/60 backdrop-blur-md">
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="font-serif text-2xl text-[#243324]">Marriage Age vs. Fertility</CardTitle>
                  <CardDescription className="text-base text-[#243324]/70 font-sans mt-1">
                    {marriageChartMode === 'scatter'
                      ? 'Connected trajectory showing how rising median age at first marriage (Brides) tracks declining TFR without dual-axis distortion.'
                      : 'Dual-axis timeline comparing median age of first marriage (Grooms & Brides) against Total Fertility Rate.'}
                  </CardDescription>
                </div>
                <div className="inline-flex bg-[#243324]/5 p-1 rounded-lg w-fit flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setMarriageChartMode('scatter')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      marriageChartMode === 'scatter' ? 'bg-[#243324] text-[#FBF9F5]' : 'text-[#243324]/70 hover:text-[#243324]'
                    }`}
                  >
                    Correlation Path
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarriageChartMode('dual')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      marriageChartMode === 'dual' ? 'bg-[#243324] text-[#FBF9F5]' : 'text-[#243324]/70 hover:text-[#243324]'
                    }`}
                  >
                    Dual-Axis Timeline
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  {marriageChartMode === 'scatter' ? (
                    <ScatterChart margin={{ top: 20, right: 30, left: 20, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} />
                      <XAxis
                        type="number"
                        dataKey="brideAge"
                        name="Bride Median Age"
                        domain={['dataMin - 0.5', 'dataMax + 0.5']}
                        tickFormatter={(v: number) => `${v}y`}
                        tick={{ fill: '#243324', opacity: 0.75, fontSize: 12 }}
                        label={{ value: 'Median Age at First Marriage (Resident Brides, Years)', position: 'insideBottom', offset: -12, fill: '#243324', fontSize: 12, opacity: 0.7 }}
                      />
                      <YAxis
                        type="number"
                        dataKey="tfr"
                        name="TFR"
                        domain={[0.7, 'auto']}
                        tick={{ fill: '#243324', opacity: 0.75, fontSize: 12 }}
                        label={{ value: 'Total Fertility Rate (TFR)', angle: -90, position: 'insideLeft', fill: '#243324', fontSize: 12, opacity: 0.7 }}
                      />
                      <ZAxis range={[45, 45]} />
                      <ReferenceLine y={2.1} stroke="#E85D04" strokeDasharray="4 4" />
                      <RechartsTooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload as { year: string; brideAge: number; groomAge: number | null; tfr: number };
                          return (
                            <div className="bg-[#FBF9F5] border border-[#243324]/15 rounded-lg p-3 shadow-md text-xs space-y-1">
                              <div className="font-serif font-semibold text-sm text-[#243324]">Year {pt.year}</div>
                              <div>TFR: <strong className="font-mono">{pt.tfr.toFixed(2)}</strong></div>
                              <div>Brides Median Age: <strong className="font-mono">{pt.brideAge.toFixed(1)} yrs</strong></div>
                              {pt.groomAge && <div>Grooms Median Age: <strong className="font-mono">{pt.groomAge.toFixed(1)} yrs</strong></div>}
                            </div>
                          );
                        }}
                      />
                      <Scatter
                        name="Annual Trajectory (Brides Age → TFR)"
                        data={scatterCorrelationData}
                        fill="#3B4D36"
                        line={{ stroke: '#3B4D36', strokeWidth: 2 }}
                      />
                    </ScatterChart>
                  ) : (
                    <LineChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                      <XAxis dataKey="year" stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dy={10} />
                      <YAxis yAxisId="left" stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dx={-10} domain={[0, 'auto']} name="TFR" />
                      <YAxis yAxisId="right" orientation="right" stroke="#5b8e7d" opacity={0.7} tick={{ fill: '#5b8e7d', opacity: 1, fontSize: 12 }} tickLine={false} axisLine={false} dx={10} domain={['auto', 'auto']} name="Age" />
                      <RechartsTooltip contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36, 51, 36, 0.1)', borderRadius: '8px', color: '#243324', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} itemStyle={{ color: '#243324' }} />
                      <Legend wrapperStyle={{ paddingTop: '20px' }} />
                      <Line yAxisId="left" type="monotone" name="Total Fertility Rate" dataKey="Total Fertility Rate (TFR)" stroke="#3B4D36" strokeWidth={3} dot={false} />
                      <Line yAxisId="right" type="monotone" name="Median Age (Grooms)" dataKey="Marriage Age - Resident Grooms" stroke="#3b6998" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                      <Line yAxisId="right" type="monotone" name="Median Age (Brides)" dataKey="Marriage Age - Resident Brides" stroke="#b08d57" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* TFR by Ethnic Group */}
          <Card className="shadow-sm border-[#243324]/10 bg-white/60 backdrop-blur-md">
            <CardHeader>
              <CardTitle className="font-serif text-2xl text-[#243324]">TFR by Ethnic Group</CardTitle>
              <CardDescription className="text-base text-[#243324]/70 font-sans">
                Fertility rate trends among Chinese, Malays, and Indians in Singapore.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dy={10} />
                    <YAxis stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dx={-10} domain={[0, 'auto']} />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36, 51, 36, 0.1)', borderRadius: '8px', color: '#243324', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} itemStyle={{ color: '#243324' }} />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    <ReferenceLine y={2.1} stroke="#E85D04" strokeDasharray="4 4" strokeOpacity={0.6} />
                    <Line type="monotone" name="Chinese" dataKey="Chinese" stroke="#bc4b51" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" name="Malays" dataKey="Malays" stroke="#2e7d6b" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" name="Indians" dataKey="Indians" stroke="#d97706" strokeWidth={2.5} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Age-Specific Fertility Rates (High-Contrast Palette) */}
          <Card className="shadow-sm border-[#243324]/10 bg-white/60 backdrop-blur-md">
            <CardHeader>
              <CardTitle className="font-serif text-2xl text-[#243324]">Age-Specific Fertility Rates</CardTitle>
              <CardDescription className="text-base text-[#243324]/70 font-sans">
                Number of live-births per 1,000 females in the specific age group.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[500px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#243324" opacity={0.1} vertical={false} />
                    <XAxis dataKey="year" stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dy={10} minTickGap={20} />
                    <YAxis stroke="#243324" opacity={0.5} tick={{ fill: '#243324', opacity: 0.7, fontSize: 12 }} tickLine={false} axisLine={false} dx={-10} />
                    <RechartsTooltip contentStyle={{ backgroundColor: '#FBF9F5', borderColor: 'rgba(36, 51, 36, 0.1)', borderRadius: '8px', color: '#243324', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }} itemStyle={{ color: '#243324' }} />
                    <Legend wrapperStyle={{ paddingTop: '20px' }} />
                    <Line type="monotone" name="20-24 Years" dataKey="20 - 24 Years" stroke="#3b6998" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" name="25-29 Years" dataKey="25 - 29 Years" stroke="#c98a1a" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" name="30-34 Years" dataKey="30 - 34 Years" stroke="#2e7d6b" strokeWidth={2.5} dot={false} />
                    <Line type="monotone" name="35-39 Years" dataKey="35 - 39 Years" stroke="#bc4b51" strokeWidth={2.2} dot={false} />
                    <Line type="monotone" name="40-44 Years" dataKey="40 - 44 Years" stroke="#7c5295" strokeWidth={2.2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>
    </div>
  );
}

import Link from 'next/link';
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card';
import { Building2, Train, Leaf, ArrowRight, LineChart, GraduationCap, Car, Baby, Wallet, Wind, Users } from 'lucide-react';
import DashboardNav from '@/components/ui/DashboardNav';
import { fetchDatasetDates } from '@/lib/fetchDates';
import { fetchNationalSnapshot } from '@/lib/homeSnapshot';
import VersionBadge from '@/components/ui/VersionBadge';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [dates, snapshot] = await Promise.all([
    fetchDatasetDates(),
    fetchNationalSnapshot(),
  ]);
  const dashboards = [
    // --- DEMOGRAPHICS & LIVING ---
    {
      title: 'Population & Ageing Atlas',
      description: 'Total population composition, animated age-sex pyramids (1960–present), super-aged milestones, life expectancy, and GHS 2025 town map.',
      icon: Users,
      href: '/demographics/population',
      status: dates.population,
      color: 'bg-teal-600/10 text-teal-800',
    },
    {
      title: 'Birth Rates & Fertility',
      description: 'Analyze Singapore\'s historical fertility trends, marriage ages, and ethnic breakdowns from 1960 onwards.',
      icon: Baby,
      href: '/demographics/birth-rates',
      status: dates.birth,
      color: 'bg-rose-500/10 text-rose-700',
    },
    {
      title: 'HDB Horizon',
      description: 'National resale price index, macro YoY trends, and interactive estate transaction explorer.',
      icon: Building2,
      href: '/hdb',
      status: dates.hdb,
      color: 'bg-emerald-500/10 text-emerald-700',
    },

    // --- ECONOMY & CAREERS ---
    {
      title: 'Household Income & Cost of Living',
      description: 'Median vs average earnings, D10/D1 wealth gap, HDB price-to-income affordability, and 2024-base CPI inflation breakdown.',
      icon: Wallet,
      href: '/economy/income',
      status: dates.income,
      color: 'bg-amber-500/10 text-amber-700',
    },
    {
      title: 'Economy & Employment',
      description: 'Tracking Singapore\'s resident unemployment rate sourced from data.gov.sg.',
      icon: LineChart,
      href: '/economy/employment',
      status: dates.employment,
      color: 'bg-purple-500/10 text-purple-700',
    },
    {
      title: 'Education & Careers',
      description: 'Analyze graduate employment survey data, starting salaries, and employment rates across autonomous universities.',
      icon: GraduationCap,
      href: '/education/ges',
      status: dates.ges,
      color: 'bg-indigo-500/10 text-indigo-700',
    },

    // --- TRANSPORT ---
    {
      title: 'Public Transport Ridership',
      description: 'Track the average daily passenger volume across Singapore\'s MRT, LRT, and Public Bus networks over the past decades.',
      icon: Train,
      href: '/transport/commuting',
      status: dates.transport,
      color: 'bg-blue-500/10 text-blue-700',
    },
    {
      title: 'COE Bidding Analytics',
      description: 'Track COE premium trends, quota supply, and bidding demand across all vehicle categories in Singapore from 2010 onwards.',
      icon: Car,
      href: '/transport/coe',
      status: dates.coe,
      color: 'bg-cyan-500/10 text-cyan-700',
    },

    // --- ENVIRONMENT ---
    {
      title: 'Air Quality & Haze',
      description: 'Real-time regional PSI and PM2.5 readings, regional air quality map, and historical haze crisis benchmarks.',
      icon: Wind,
      href: '/environment/air-quality',
      status: 'Live (hourly)',
      color: 'bg-slate-500/10 text-slate-700',
    },
    {
      title: 'Climate Change & Weather',
      description: 'Track Singapore\'s rising surface temperatures, anomaly baselines, historical rainfall patterns, and long-term climate shifts.',
      icon: Leaf,
      href: '/environment/climate',
      status: dates.climate,
      color: 'bg-green-500/10 text-green-700',
    }
  ];

  return (
    <main className="min-h-screen bg-[#FBF9F5] text-[#243324] font-sans selection:bg-[#E8DCC4] selection:text-[#1F2B1D]">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full bg-[#FBF9F5]/90 backdrop-blur-xl border-b border-[#243324]/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LineChart className="w-6 h-6" />
            <span className="font-serif font-medium text-xl tracking-tight">SG DataViz</span>
            <VersionBadge />
          </div>
          <DashboardNav />
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-14 sm:pt-18 md:pt-20 pb-10 sm:pb-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-center">
        {/* Merlion Background - Constrained to top area */}
        <div 
          className="absolute inset-x-0 top-0 h-[400px] pointer-events-none z-0" 
          style={{
            backgroundImage: "url('/merlion-bg.jpg')",
            backgroundPosition: 'center top',
            backgroundSize: 'contain',
            backgroundRepeat: 'no-repeat',
            opacity: 0.05,
            mixBlendMode: 'multiply'
          }}
        />
        <div className="relative z-10 space-y-6 mb-10 mt-2 sm:mt-6">
          <h1 className="font-serif text-3xl sm:text-5xl md:text-7xl tracking-tight text-[#1F2B1D] max-w-4xl mx-auto leading-tight">
            Unlock the story of Singapore through open data.
          </h1>
          <p className="text-base sm:text-lg md:text-xl text-[#243324]/70 max-w-4xl mx-auto font-light leading-relaxed">
            A centralized portal for interactive visualizations built on public datasets from data.gov.sg. 
            Explore demographics, economy, housing, and national statistics.
          </p>
        </div>
        
        {/* Featured Banner */}
        <div className="relative z-10 max-w-5xl mx-auto">
          <Link href="/singapore-story">
            <Card className="bg-[#1F2B1D] text-[#FBF9F5] border-none shadow-xl hover:-translate-y-1 transition-transform overflow-hidden group">
              <CardContent className="p-6 sm:p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
                <div className="text-left space-y-2">
                  <h2 className="font-serif text-3xl md:text-4xl font-medium tracking-tight">The Singapore Story</h2>
                  <p className="text-[#FBF9F5]/75 text-base sm:text-lg">A unified, interactive timeline &amp; indexed comparison tracing Singapore across key national indicators.</p>
                </div>
                <div className="flex-shrink-0 flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#FBF9F5]/10 group-hover:bg-[#FBF9F5]/20 transition-colors">
                  <ArrowRight className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      </section>

      {/* Singapore at a Glance — Live Macro Snapshot */}
      {snapshot.length > 0 && (
        <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto pb-12">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-serif text-xl sm:text-2xl text-[#1F2B1D] tracking-tight">
              Singapore at a Glance
            </h2>
            <span className="text-xs font-sans uppercase tracking-wider text-[#243324]/55">
              Live Official Indicators • data.gov.sg
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {snapshot.map((m) => (
              <Link key={m.id} href={m.href} className="group">
                <Card className="h-full bg-white border-[#243324]/10 shadow-sm hover:shadow-md hover:border-[#243324]/25 transition-all">
                  <CardContent className="p-4 flex flex-col justify-between h-full">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#243324]/60 leading-snug">
                      {m.label}
                    </div>
                    <div className="mt-2">
                      <div className="text-2xl sm:text-3xl font-serif font-medium text-[#1F2B1D] group-hover:text-emerald-800 transition-colors">
                        {m.value}
                      </div>
                      {m.deltaText && (
                        <div
                          className={`text-xs font-mono font-medium mt-1 ${
                            m.deltaTone === 'positive'
                              ? 'text-emerald-700'
                              : m.deltaTone === 'negative'
                              ? 'text-rose-700'
                              : 'text-[#243324]/65'
                          }`}
                        >
                          {m.deltaText}
                        </div>
                      )}
                      <div className="text-[11px] text-[#243324]/55 mt-1 leading-tight">
                        {m.sublabel}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Dashboard Grid */}
      <section className="px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto pb-24">
        <div className="flex items-baseline justify-between mb-4">
          <h2 className="font-serif text-xl sm:text-2xl text-[#1F2B1D] tracking-tight">
            Explore Dashboards
          </h2>
          <span className="text-xs font-sans text-[#243324]/55">
            {dashboards.length} interactive modules
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-6">
          {dashboards.map((dashboard, i) => (
            <Link key={i} href={dashboard.href} className={`group md:col-span-3 lg:col-span-2 ${dashboard.href === '#' ? 'pointer-events-none' : ''}`}>
              <Card className={`relative h-full p-4 sm:p-5 flex flex-col justify-between transition-all duration-300 border-[#243324]/10 shadow-sm overflow-hidden ${dashboard.href !== '#' ? 'hover:shadow-md hover:border-[#243324]/20 hover:-translate-y-1 bg-white' : 'bg-[#243324]/[0.02] opacity-80'}`}>
                {/* Badge Flush Tag in top-right corner */}
                {dashboard.status && (
                  <div className="absolute top-0 right-0">
                    <span className="inline-block bg-[#243324] text-white text-[11px] font-medium tracking-tight px-3 py-1 rounded-bl-lg rounded-tr-xl">
                      {dashboard.status}
                    </span>
                  </div>
                )}

                <div className="flex-1">
                  <div className="mb-3.5">
                    <div className={`p-2.5 rounded-xl w-fit ${dashboard.color}`}>
                      <dashboard.icon className="w-5 h-5" />
                    </div>
                  </div>
                  <CardTitle className="font-serif text-xl sm:text-2xl group-hover:text-emerald-700 transition-colors">
                    {dashboard.title}
                  </CardTitle>
                  <CardDescription className="text-sm sm:text-base text-[#243324]/70 leading-relaxed mt-2">
                    {dashboard.description}
                  </CardDescription>
                </div>

                <div className="pt-4 mt-4 border-t border-[#243324]/5">
                  <div className={`flex items-center gap-2 text-sm font-medium ${dashboard.href !== '#' ? 'text-[#243324]' : 'text-[#243324]/40'}`}>
                    {dashboard.href !== '#' ? 'Launch Dashboard' : 'In Development'}
                    <ArrowRight className={`w-4 h-4 ${dashboard.href !== '#' ? 'group-hover:translate-x-1 transition-transform' : ''}`} />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

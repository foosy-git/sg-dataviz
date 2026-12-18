import SingaporeStoryDashboard from '@/components/story/SingaporeStoryDashboard';
import fs from 'fs';
import path from 'path';
import ErrorState from '@/components/ui/ErrorState';
import { dataGovFetchJson } from '@/lib/dataGov';

const HISTORICAL_COE: Record<number, number> = {
  2000: 38981, 2001: 27099, 2002: 30948, 2003: 28755, 2004: 25181,
  2005: 16551, 2006: 11187, 2007: 14101, 2008: 12330, 2009: 11600
};

export const dynamic = 'force-dynamic'; // Prevent build-time rendering which fails without API keys

let cachedTimelineData: any[] | null = null;
let lastTimelineFetch = 0;
const TIMELINE_CACHE_TTL = 3600 * 1000; // 1 hour cache

async function fetchDatastore(url: string): Promise<any[]> {
  // Several of these payloads exceed the 2 MB Next.js Data Cache limit, so bypass it
  // and rely on the page-level in-memory cache (TIMELINE_CACHE_TTL) instead.
  const json = await dataGovFetchJson<{ result?: { records?: any[] } }>(url, { noStore: true, timeoutMs: 10000 });
  return json?.result?.records || [];
}

export default async function SingaporeStoryPage() {
  const now = Date.now();
  if (cachedTimelineData && (now - lastTimelineFetch < TIMELINE_CACHE_TTL)) {
    return (
      <main className="min-h-screen bg-[#FBF9F5] text-[#243324] font-sans selection:bg-[#E8DCC4] selection:text-[#1F2B1D]">
        <SingaporeStoryDashboard initialData={cachedTimelineData} />
      </main>
    );
  }

  try {
    const [birthData, incomeData, coeData, climateData, unempData, hdbLiveData, popData] = await Promise.all([
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_e39eeaeadb571c0d0725ef1eec48d166&limit=100'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_c74ebe613db891d25e4836aaf98d7a47&limit=100'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_69b3380ad7e51aff3a7dcc84eba52b8a&limit=50000'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_755290a24afe70c8f9e8bcbf9f251573&limit=10000'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_285a079d823a1cc22dffb9cac325f81a&limit=10'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_8b84c4ee58e3cfc0ece0d773c8ca6abc&sort=month%20desc&limit=10000'),
      fetchDatastore('https://data.gov.sg/api/action/datastore_search?resource_id=d_3d227e5d9fdec73f3bcadce671c333a6&limit=20')
    ]);

    const hdbAvgDataPath = path.join(process.cwd(), 'public', 'hdb_historical_avg.json');
    let hdbAvgData: Record<string, number> = {};
    if (fs.existsSync(hdbAvgDataPath)) {
      hdbAvgData = JSON.parse(fs.readFileSync(hdbAvgDataPath, 'utf8'));
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const yearsMap: Record<number, any> = {};

    const initYear = (y: number) => {
      if (!yearsMap[y]) yearsMap[y] = { 
        year: y, birthRate: null, medianIncome: null, 
        coeSum: 0, coeCount: 0, hdbAvg: null, hdbSum: 0, hdbCount: 0, 
        tempSum: 0, tempCount: 0, unemployment: null, population: null
      };
    };

    // 1. Birth Rates (Wide format: DataSeries, 1960, 1961...)
    if (birthData.length > 0) {
      const yearKeys = Object.keys(birthData[0]).filter(k => !isNaN(Number(k)));
      for (const year of yearKeys) {
        initYear(Number(year));
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const series = birthData.find((r: any) => r.DataSeries.includes('Total Fertility Rate'));
        if (series) {
          const value = series[year];
          yearsMap[Number(year)].birthRate = (value === 'na' || value === 'n.a.' || value === '-' || !value) ? null : parseFloat(value);
        }
      }
    }

    // 2. Median Income
    for (const row of incomeData) {
      if (row.Dollar) {
        const y = parseInt(row.Dollar);
        initYear(y);
        yearsMap[y].medianIncome = Number(row.ResidentEmployedHouseholds_Median1);
      }
    }

    // 3. COE (Category A average)
    for (const [yStr, price] of Object.entries(HISTORICAL_COE)) {
      const y = parseInt(yStr);
      initYear(y);
      yearsMap[y].coeSum += price;
      yearsMap[y].coeCount += 1;
    }
    for (const row of coeData) {
      if (row.vehicle_class === 'Category A' || row.vehicle_class === 'Category A (Cars up to 1600cc and 97kW)' || row.vehicle_class === 'Category A (Cars up to 1600cc & 97kW)') {
        const y = parseInt(row.month.split('-')[0]);
        if (y < 2010) continue; // Deduplicate
        initYear(y);
        yearsMap[y].coeSum += Number(row.premium);
        yearsMap[y].coeCount += 1;
      }
    }

    // 4. Climate (Mean Surface Temp)
    for (const row of climateData) {
      if (row.month) {
        const y = parseInt(row.month.split('-')[0]);
        initYear(y);
        yearsMap[y].tempSum += Number(row.mean_temp);
        yearsMap[y].tempCount += 1;
      }
    }

    // 5. HDB Resale (Annual Average Price)
    for (const [yStr, avgPrice] of Object.entries(hdbAvgData)) {
      const y = parseInt(yStr);
      initYear(y);
      yearsMap[y].hdbAvg = avgPrice;
    }
    for (const row of hdbLiveData) {
      if (row.month && row.resale_price) {
        const y = parseInt(row.month.split('-')[0]);
        // Only accumulate live transactions for years not covered in the benchmark historical dataset
        if (!hdbAvgData[String(y)]) {
          initYear(y);
          yearsMap[y].hdbSum += Number(row.resale_price);
          yearsMap[y].hdbCount += 1;
        }
      }
    }

    // 6. Unemployment Rate
    if (unempData.length > 0) {
      const yearKeys = Object.keys(unempData[0]).filter(k => !isNaN(Number(k)));
      for (const year of yearKeys) {
        initYear(Number(year));
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const series = unempData.find((r: any) => r.DataSeries.includes('Resident Unemployment Rate'));
        if (series) {
          const value = series[year];
          yearsMap[Number(year)].unemployment = (value === 'na' || value === 'n.a.' || value === '-' || !value) ? null : parseFloat(value);
        }
      }
    }

    // 7. Total Population
    if (popData.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const popSeries = popData.find((r: any) => String(r.DataSeries || '').trim() === 'Total Population');
      if (popSeries) {
        const yearKeys = Object.keys(popSeries).filter(k => !isNaN(Number(k)));
        for (const year of yearKeys) {
          const yNum = Number(year);
          initYear(yNum);
          const v = popSeries[year];
          yearsMap[yNum].population = (v === 'na' || v === 'n.a.' || v === '-' || !v) ? null : Number(v);
        }
      }
    }

    // Finalize aggregations
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const timelineData = Object.values(yearsMap).map((d: any) => ({
      year: d.year,
      birthRate: d.birthRate,
      medianIncome: d.medianIncome,
      coePremium: d.coeCount > 0 ? Math.round(d.coeSum / d.coeCount) : null,
      hdbPrice: d.hdbAvg !== null && d.hdbAvg !== undefined ? d.hdbAvg : (d.hdbCount > 0 ? Math.round(d.hdbSum / d.hdbCount) : null),
      temperature: d.tempCount > 0 ? Number((d.tempSum / d.tempCount).toFixed(2)) : null,
      unemployment: d.unemployment,
      population: d.population,
    })).sort((a, b) => a.year - b.year);

    // Limit to 2000-2026
    const filteredTimeline = timelineData.filter(d => d.year >= 2000 && d.year <= 2026);
    if (filteredTimeline.length > 0) {
      cachedTimelineData = filteredTimeline;
      lastTimelineFetch = now;
    }

    return (
      <main className="min-h-screen bg-[#FBF9F5] text-[#243324] font-sans selection:bg-[#E8DCC4] selection:text-[#1F2B1D]">
        <SingaporeStoryDashboard initialData={filteredTimeline} />
      </main>
    );

  } catch (error) {
    console.error('Error fetching data for Singapore Story:', error);
    if (cachedTimelineData) {
      return (
        <main className="min-h-screen bg-[#FBF9F5] text-[#243324] font-sans selection:bg-[#E8DCC4] selection:text-[#1F2B1D]">
          <SingaporeStoryDashboard initialData={cachedTimelineData} />
        </main>
      );
    }
    return <ErrorState />;
  }
}

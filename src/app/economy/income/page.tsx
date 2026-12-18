import IncomeDashboard, { CpiCategoryPoint } from '@/components/economy/IncomeDashboard';
import { Metadata } from 'next';
import fs from 'fs';
import path from 'path';
import ErrorState from '@/components/ui/ErrorState';
import { fetchDatastore, REVALIDATE } from '@/lib/dataGov';

export const metadata: Metadata = {
  title: 'Household Income & Cost of Living | SG DataViz',
  description: 'Analyze Singapore\'s household income trends, D10/D1 inequality ratio, HDB price-to-income affordability, and 2024-base CPI inflation breakdown.',
};

export const dynamic = 'force-dynamic';

const CPI_CATEGORIES = [
  'All Items',
  'Food',
  'Housing & Utilities',
  'Transport',
  'Health',
  'Education',
  'Recreation, Sport & Culture',
];

export default async function HouseholdIncomePage() {
  try {
    const opts = { revalidate: REVALIDATE.daily };
    const [medianData, decileData, cpiData, dwellingData, cpi2024Data] = await Promise.all([
      fetchDatastore('d_c74ebe613db891d25e4836aaf98d7a47', { limit: 100 }, opts),
      fetchDatastore('d_b37bc6f05c76337ad51aefddf0b7c888', { limit: 100 }, opts),
      fetchDatastore('d_b7c2e74824c179995d15d73eac845ba1', { limit: 500 }, opts),
      fetchDatastore('d_ce5d8bb5c34f6b78b5b2f1fab09ccbce', { limit: 100 }, opts),
      fetchDatastore('d_bdaff844e3ef89d39fceb962ff8f0791', { limit: 220 }, opts),
    ]);

    if (!medianData || !decileData || !cpiData || !dwellingData) {
      return <ErrorState />;
    }

    const rawMedians = medianData.result?.records || [];
    const rawDeciles = decileData.result?.records || [];
    const rawCPI = cpiData.result?.records || [];
    const rawDwelling = dwellingData.result?.records || [];

    // Load bundled historical HDB annual average prices for cross-domain Price-to-Income ratio
    let hdbAvgMap: Record<string, number> = {};
    try {
      const hdbPath = path.join(process.cwd(), 'public', 'hdb_historical_avg.json');
      if (fs.existsSync(hdbPath)) {
        hdbAvgMap = JSON.parse(fs.readFileSync(hdbPath, 'utf8'));
      }
    } catch {
      hdbAvgMap = {};
    }

    const generalCPI = rawCPI.filter((r: any) => r.category === 'General');
    const baseCpiRecord = generalCPI.find((r: any) => r.year === '2008');
    const baseCpi = baseCpiRecord ? Number(baseCpiRecord.cpi) : 100;

    const years = rawMedians.map((r: any) => r.Dollar).filter(Boolean).sort();

    const mergedData = years.map((year: string) => {
      const medRow = rawMedians.find((r: any) => r.Dollar === year);
      const dwellRow = rawDwelling.find((r: any) => r.Dollar === year);
      const cpiRow = generalCPI.find((r: any) => r.year === year);
      
      const nominalMedian = medRow ? Number(medRow.ResidentEmployedHouseholds_Median1) : null;
      const currentCpi = cpiRow ? Number(cpiRow.cpi) : null;
      let realMedian = null;

      // Calculate Real Income (Base Year 2008 using official SingStat CPI series)
      if (nominalMedian && currentCpi && currentCpi > 0) {
        realMedian = nominalMedian * (baseCpi / currentCpi);
      }
      
      const d1 = rawDeciles.find((r: any) => r.Dollar === '1st (Lowest)')?.[year];
      const d2 = rawDeciles.find((r: any) => r.Dollar === '2nd')?.[year];
      const d3 = rawDeciles.find((r: any) => r.Dollar === '3rd')?.[year];
      const d4 = rawDeciles.find((r: any) => r.Dollar === '4th')?.[year];
      const d5 = rawDeciles.find((r: any) => r.Dollar === '5th')?.[year];
      const d6 = rawDeciles.find((r: any) => r.Dollar === '6th')?.[year];
      const d7 = rawDeciles.find((r: any) => r.Dollar === '7th')?.[year];
      const d8 = rawDeciles.find((r: any) => r.Dollar === '8th')?.[year];
      const d9 = rawDeciles.find((r: any) => r.Dollar === '9th')?.[year];
      const d10 = rawDeciles.find((r: any) => r.Dollar === '10th (Highest)')?.[year];

      const decile1 = d1 ? Number(d1) : null;
      const decile10 = d10 ? Number(d10) : null;
      const d10ToD1Ratio =
        decile10 && decile1 && decile1 > 0 ? Number((decile10 / decile1).toFixed(2)) : null;

      const hdbPrice = hdbAvgMap[year] ?? null;
      const hdbPriceToIncome =
        hdbPrice && nominalMedian && nominalMedian > 0
          ? Number((hdbPrice / (nominalMedian * 12)).toFixed(2))
          : null;

      return {
        year,
        median: nominalMedian,
        realMedian: realMedian ? Math.round(realMedian) : null,
        average: medRow ? Number(medRow.ResidentEmployedHouseholds_Average) : null,
        unemployment: null,
        d10ToD1Ratio,
        hdbAvgPrice: hdbPrice,
        hdbPriceToIncome,
        
        // Housing
        hdb1_2: dwellRow ? Number(dwellRow.HDB1_and2_RoomFlats1) : null,
        hdb3: dwellRow ? Number(dwellRow.HDB3_RoomFlats) : null,
        hdb4: dwellRow ? Number(dwellRow.HDB4_RoomFlats) : null,
        hdb5_exec: dwellRow ? Number(dwellRow.HDB5_RoomandExecutiveFlats) : null,
        condo: dwellRow ? Number(dwellRow.CondominiumsandOtherApartments) : null,
        landed: dwellRow ? Number(dwellRow.LandedProperties) : null,

        // Deciles
        decile1,
        decile2: d2 ? Number(d2) : null,
        decile3: d3 ? Number(d3) : null,
        decile4: d4 ? Number(d4) : null,
        decile5: d5 ? Number(d5) : null,
        decile6: d6 ? Number(d6) : null,
        decile7: d7 ? Number(d7) : null,
        decile8: d8 ? Number(d8) : null,
        decile9: d9 ? Number(d9) : null,
        decile10,
      };
    });

    // Extract latest 2024-base CPI YoY inflation by category
    const cpiBreakdown: CpiCategoryPoint[] = [];
    let cpiLatestMonth = '';
    const cpi2024Rows = cpi2024Data?.result?.records ?? [];
    if (cpi2024Rows.length > 0) {
      const monthCols = Object.keys(cpi2024Rows[0]).filter((k) => /^\d{4}[A-Z][a-z]{2}$/.test(k));
      const monthOrder: Record<string, number> = {
        Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
        Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
      };
      monthCols.sort((a, b) => {
        const ya = Number(a.slice(0, 4));
        const yb = Number(b.slice(0, 4));
        if (ya !== yb) return yb - ya;
        return (monthOrder[b.slice(4)] || 0) - (monthOrder[a.slice(4)] || 0);
      });

      const latestCol = monthCols[0];
      if (latestCol) {
        const prevYearCol = `${Number(latestCol.slice(0, 4)) - 1}${latestCol.slice(4)}`;
        cpiLatestMonth = `${latestCol.slice(4)} ${latestCol.slice(0, 4)}`;
        for (const cat of CPI_CATEGORIES) {
          const row = cpi2024Rows.find((r: Record<string, unknown>) => String(r.DataSeries || '').trim() === cat);
          if (!row) continue;
          const cur = Number(row[latestCol]);
          const prev = Number(row[prevYearCol]);
          if (Number.isFinite(cur) && Number.isFinite(prev) && prev > 0) {
            cpiBreakdown.push({
              category: cat,
              index2024: Number(cur.toFixed(1)),
              yoyPct: Number((((cur - prev) / prev) * 100).toFixed(2)),
            });
          }
        }
      }
    }

    return (
      <IncomeDashboard
        initialData={mergedData}
        cpiBreakdown={cpiBreakdown}
        cpiLatestMonth={cpiLatestMonth}
      />
    );
  } catch (error) {
    console.error('Income data fetch error:', error);
    return <ErrorState />;
  }
}


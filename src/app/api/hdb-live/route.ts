import { NextResponse } from 'next/server';
import { getAllHdbRecords, getHdbResaleIndexData, getHdbAnnualTrendData } from '@/lib/hdb';
import { median, monthlyMedianTrend } from '@/lib/stats';

export const dynamic = 'force-dynamic';

const ALLOWED_SORT_KEYS = ['month', 'resalePrice', 'floorAreaSqm', 'pricePerSqft', 'remainingLeaseYears', 'town', 'flatType'];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  
  try {
    // Full dataset (2017+), cached in memory with on-disk snapshot fallback — see lib/hdb.ts.
    const { records: dataset, fetchedAt, source } = await getAllHdbRecords();
    let allRecords = dataset;

    // Available dataset date bounds (2017-01 onwards), derived from the data itself.
    const minAvailableMonth = '2017-01';
    let maxAvailableMonth = '2017-01';
    for (const r of allRecords) {
      if (r.month && r.month > maxAvailableMonth) {
        maxAvailableMonth = r.month;
      }
    }

    // Filter Logic & Parameter Sanitization
    const townsParam = searchParams.get('towns');
    const flatTypesParam = searchParams.get('flatTypes');
    const minLease = Math.max(0, Number(searchParams.get('minLease')) || 0);
    const maxLease = Math.min(99, Number(searchParams.get('maxLease')) || 99);
    
    // Strict bounding to ensure only months with data can be queried
    const rawStartMonth = searchParams.get('startMonth');
    const rawEndMonth = searchParams.get('endMonth');

    let startMonth = rawStartMonth || minAvailableMonth;
    if (startMonth < minAvailableMonth) startMonth = minAvailableMonth;
    if (startMonth > maxAvailableMonth) startMonth = maxAvailableMonth;

    let endMonth = rawEndMonth || maxAvailableMonth;
    if (endMonth > maxAvailableMonth) endMonth = maxAvailableMonth;
    if (endMonth < minAvailableMonth) endMonth = minAvailableMonth;

    if (startMonth > endMonth) {
      startMonth = minAvailableMonth;
      endMonth = maxAvailableMonth;
    }

    const page = Math.max(0, parseInt(searchParams.get('page') || '0', 10) || 0);
    const rawSortKey = searchParams.get('sortKey') || 'month';
    const sortKey = ALLOWED_SORT_KEYS.includes(rawSortKey) ? rawSortKey : 'month';
    const sortDir = searchParams.get('sortDir') === 'asc' ? 'asc' : 'desc';
    const search = (searchParams.get('search') || '').slice(0, 100).toLowerCase();

    const selectedTowns = townsParam ? townsParam.split(',').filter(Boolean) : [];
    const selectedFlatTypes = flatTypesParam ? flatTypesParam.split(',').filter(Boolean) : [];

    allRecords = allRecords.filter(record => {
      if (selectedTowns.length > 0 && !selectedTowns.includes(record.town)) return false;
      if (selectedFlatTypes.length > 0 && !selectedFlatTypes.includes(record.flatType)) return false;
      if (record.remainingLeaseYears < minLease || record.remainingLeaseYears > maxLease) return false;
      if (record.month < startMonth || record.month > endMonth) return false;
      if (search) {
         if (!record.streetName.toLowerCase().includes(search) &&
             !record.town.toLowerCase().includes(search) &&
             !record.flatModel.toLowerCase().includes(search) &&
             !record.flatType.toLowerCase().includes(search) &&
             !record.block.toLowerCase().includes(search)) {
            return false;
         }
      }
      return true;
    });

    // Aggregations
    const totalTransactions = allRecords.length;
    let totalPsf = 0;
    const townMap: Record<string, { town: string; prices: number[] }> = {};
    const millionDollar = [];

    for (const r of allRecords) {
      totalPsf += r.pricePerSqft;

      if (!townMap[r.town]) townMap[r.town] = { town: r.town, prices: [] };
      townMap[r.town].prices.push(r.resalePrice);

      if (r.resalePrice >= 1000000) millionDollar.push(r);
    }

    const calcMedian = median;

    const medianPrice = calcMedian(allRecords.map(r => r.resalePrice));
    // Labelled "Avg PSF" in the UI, so an arithmetic mean is intentional here.
    const avgPsf = totalTransactions ? Math.round(totalPsf / totalTransactions) : 0;

    // True monthly medians (overall + per town + per flat type) — AGENTS.md §5A.
    const macroTrend = monthlyMedianTrend(allRecords);

    const townHeatmap = Object.values(townMap)
      .map(g => ({ 
        town: g.town.length > 10 ? g.town.substring(0,10)+'...' : g.town, 
        fullTown: g.town, 
        medianPrice: calcMedian(g.prices),
        volume: g.prices.length 
      }))
      .sort((a, b) => b.medianPrice - a.medianPrice);

    millionDollar.sort((a, b) => b.resalePrice - a.resalePrice);
    
    const step = Math.ceil(allRecords.length / 2000) || 1;
    const leaseDecay = allRecords.filter((_, i) => i % step === 0).map(d => ({
      remainingLease: Math.round(d.remainingLeaseYears), price: d.resalePrice, town: d.town, details: `${d.block} ${d.streetName}`
    }));

    // Sorting & Pagination for Table
    allRecords.sort((a, b) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const aVal = (a as any)[sortKey];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const bVal = (b as any)[sortKey];
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    const tableData = allRecords.slice(page * 50, (page + 1) * 50);

    const [resaleIndex, annualTrend] = await Promise.all([
      getHdbResaleIndexData(),
      Promise.resolve(getHdbAnnualTrendData())
    ]);

    return NextResponse.json({
      success: true,
      data: {
        totalTransactions,
        medianPrice,
        avgPsf,
        macroTrend,
        townHeatmap,
        millionDollar: millionDollar.slice(0, 15),
        leaseDecay,
        tableData,
        resaleIndex,
        annualTrend,
        dateBounds: {
          minMonth: minAvailableMonth,
          maxMonth: maxAvailableMonth
        },
        dataFreshness: {
          fetchedAt: new Date(fetchedAt).toISOString(),
          source
        }
      }
    }, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600'
      }
    });
  } catch (error) {
    console.error('Error fetching live HDB data:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch HDB data' }, { status: 500 });
  }
}

import COEDashboard from '@/components/transport/COEDashboard';
import { Suspense } from 'react';
import { fetchDatastore } from '@/lib/dataGov';

const COE_RESOURCE_ID = 'd_69b3380ad7e51aff3a7dcc84eba52b8a';

let cachedCOEData: any[] | null = null;
let lastCOEFetch = 0;
const COE_CACHE_TTL = 3600 * 1000; // 1 hour cache

async function getCOEData() {
  const now = Date.now();
  if (cachedCOEData && (now - lastCOEFetch < COE_CACHE_TTL)) {
    return cachedCOEData;
  }

  try {
    // Large payload (> 2 MB Data Cache limit), so rely on the in-memory cache above.
    const data = await fetchDatastore(COE_RESOURCE_ID, { limit: 10000 }, { noStore: true, timeoutMs: 8000 });
    if (!data) throw new Error('Failed to fetch COE data');
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cachedCOEData = (data.result?.records || []).map((d: any) => {
      // Generate a sortable date string like "2024-05 Bidding 1"
      const formattedDate = `${d.month} (Bid ${d.bidding_no})`;
      return {
        month: d.month,
        bidding_no: Number(d.bidding_no),
        formattedDate,
        vehicle_class: d.vehicle_class,
        quota: Number(d.quota),
        bids_success: Number(d.bids_success),
        bids_received: Number(d.bids_received),
        premium: Number(d.premium)
      };
    }).sort((a: any, b: any) => {
      if (a.month === b.month) return a.bidding_no - b.bidding_no;
      return a.month.localeCompare(b.month);
    });

    lastCOEFetch = now;
    return cachedCOEData;
  } catch (err) {
    if (cachedCOEData) {
      console.warn('COE fetch failed, serving previous cached data:', err);
      return cachedCOEData;
    }
    throw err;
  }
}

export const dynamic = 'force-dynamic';

export default async function COEPage() {
  const data = (await getCOEData()) || [];
  
  return (
    <main className="min-h-screen bg-[#FBF9F5]">
      <Suspense fallback={<div className="p-20 text-center">Loading COE data...</div>}>
        <COEDashboard initialData={data} />
      </Suspense>
    </main>
  );
}

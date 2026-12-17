import ClimateDashboard from '@/components/environment/ClimateDashboard';
import { Suspense } from 'react';
import { fetchDatastore, REVALIDATE } from '@/lib/dataGov';

const TEMP_RESOURCE_ID = 'd_755290a24afe70c8f9e8bcbf9f251573';
const RAIN_RESOURCE_ID = 'd_b16d06b83473fdfcc92ed9d37b66ba58';

async function getClimateData() {
  const [tempData, rainData] = await Promise.all([
    fetchDatastore(TEMP_RESOURCE_ID, { limit: 2000 }, { revalidate: REVALIDATE.hourly }),
    fetchDatastore(RAIN_RESOURCE_ID, { limit: 2000 }, { revalidate: REVALIDATE.hourly })
  ]);
  
  if (!tempData?.result || !rainData?.result) throw new Error('Failed to fetch Climate data');
  
  // Merge the two datasets by 'month'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const map = new Map<string, any>();
  
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tempData.result.records.forEach((d: any) => {
    map.set(d.month, { 
      month: d.month, 
      year: d.month.substring(0, 4),
      mean_temp: Number(d.mean_temp) 
    });
  });
  
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rainData.result.records.forEach((d: any) => {
    if (map.has(d.month)) {
      map.get(d.month).total_rainfall = Number(d.total_rainfall);
    } else {
      map.set(d.month, { 
        month: d.month, 
        year: d.month.substring(0, 4),
        total_rainfall: Number(d.total_rainfall) 
      });
    }
  });

  const merged = Array.from(map.values())
    .sort((a, b) => a.month.localeCompare(b.month)); // Oldest first
    
  return merged;
}

export const dynamic = 'force-dynamic';

export default async function ClimatePage() {
  const data = await getClimateData();
  
  return (
    <main className="min-h-screen bg-[#FBF9F5]">
      <Suspense fallback={<div className="p-20 text-center">Loading Climate data...</div>}>
        <ClimateDashboard initialData={data} />
      </Suspense>
    </main>
  );
}

import AirQualityDashboard from '@/components/environment/AirQualityDashboard';
import { Suspense } from 'react';
import { dataGovFetchJson, REVALIDATE } from '@/lib/dataGov';

const PSI_API = 'https://api.data.gov.sg/v1/environment/psi';
const PM25_API = 'https://api.data.gov.sg/v1/environment/pm25';

export const dynamic = 'force-dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type EnvApiResponse = { items?: any[] };

async function getAirQualityData() {
  const now = new Date();
  const sgTime = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const dateStrs: string[] = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(sgTime.getTime() - i * 24 * 60 * 60 * 1000);
    dateStrs.push(d.toISOString().split('T')[0]);
  }
  const todayStr = dateStrs[dateStrs.length - 1];
  
  try {
    // Past days are immutable (cache 24h); today updates hourly (cache 5m).
    const optsFor = (ds: string) => ({
      revalidate: ds === todayStr ? 300 : REVALIDATE.daily,
      timeoutMs: 8000,
      retries: 1,
    });

    const psiPromises = dateStrs.map(ds => 
      dataGovFetchJson<EnvApiResponse>(`${PSI_API}?date=${ds}`, optsFor(ds))
    );
    const pm25Promises = dateStrs.map(ds => 
      dataGovFetchJson<EnvApiResponse>(`${PM25_API}?date=${ds}`, optsFor(ds))
    );

    const [psiResults, pm25Results] = await Promise.all([
      Promise.all(psiPromises),
      Promise.all(pm25Promises)
    ]);

    const allPsiItems = psiResults.flatMap(r => r?.items || []);
    const allPm25Items = pm25Results.flatMap(r => r?.items || []);

    return {
      psi: allPsiItems[allPsiItems.length - 1] || null,
      pm25: allPm25Items[allPm25Items.length - 1] || null,
      psiHistory: allPsiItems,
      pm25History: allPm25Items
    };
  } catch (e) {
    console.error('Failed to fetch Air Quality data:', e);
    return { psi: null, pm25: null, psiHistory: [], pm25History: [] };
  }
}

export default async function AirQualityPage() {
  const psiData = await getAirQualityData();
  
  return (
    <main className="min-h-screen bg-[#FBF9F5]">
      <Suspense fallback={<div className="p-20 text-center">Loading Air Quality data...</div>}>
        <AirQualityDashboard psiData={psiData} />
      </Suspense>
    </main>
  );
}

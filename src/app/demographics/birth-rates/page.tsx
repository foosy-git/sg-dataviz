import BirthRatesDashboard from '@/components/demographics/BirthRatesDashboard';
import { fetchDatastoreRecords, REVALIDATE } from '@/lib/dataGov';

export const dynamic = 'force-dynamic';

export default async function BirthRatesPage() {
  // Annual series: cache upstream responses for 24 hours.
  const opts = { revalidate: REVALIDATE.daily };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [fertilityRaw, marriageAgeRaw]: [any[], any[]] = await Promise.all([
    fetchDatastoreRecords('d_e39eeaeadb571c0d0725ef1eec48d166', { limit: 50 }, opts),
    fetchDatastoreRecords('d_48bab86448603efe0a6f0fcd6aa545b6', { limit: 10 }, opts)
  ]);

  const yearDataMap = new Map();

  const getYearData = (year: string) => {
    if (!yearDataMap.has(year)) yearDataMap.set(year, { year });
    return yearDataMap.get(year);
  };

  if (fertilityRaw.length > 0) {
    const yearKeys = Object.keys(fertilityRaw[0]).filter(k => !isNaN(Number(k)));
    for (const year of yearKeys) {
      const yd = getYearData(year);
      for (const series of fertilityRaw) {
        const seriesName = series.DataSeries.trim();
        const value = series[year];
        yd[seriesName] = (value === 'na' || value === 'n.a.' || value === '-' || !value) ? null : parseFloat(value);
      }
    }
  }

  if (marriageAgeRaw.length > 0) {
    const yearKeys = Object.keys(marriageAgeRaw[0]).filter(k => !isNaN(Number(k)));
    for (const year of yearKeys) {
      const yd = getYearData(year);
      for (const series of marriageAgeRaw) {
        const seriesName = "Marriage Age - " + series.DataSeries.trim();
        const value = series[year];
        yd[seriesName] = (value === 'na' || value === 'n.a.' || value === '-' || !value) ? null : parseFloat(value);
      }
    }
  }



  const data = Array.from(yearDataMap.values()).sort((a, b) => parseInt(a.year) - parseInt(b.year));

  return (
    <BirthRatesDashboard data={data} />
  );
}

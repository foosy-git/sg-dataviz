import GESDashboard from '@/components/education/GESDashboard';
import { fetchDatastoreRecords, REVALIDATE } from '@/lib/dataGov';

export const dynamic = 'force-dynamic';

export default async function GESPage() {
  // Annual survey: cache upstream response for 24 hours in the Next.js Data Cache.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawData: any[] = await fetchDatastoreRecords(
    'd_3c55210de27fcccda2ed0c63fdd2b352',
    { limit: 5000 },
    { revalidate: REVALIDATE.daily }
  );

  // Parse numeric fields
  const data = rawData.map((d: any) => {
    const parseNum = (val: string) => {
      if (!val) return null;
      const clean = val.toString().toLowerCase().trim();
      if (clean === 'na' || clean === 'n.a.' || clean === '-') return null;
      const num = parseFloat(val);
      return isNaN(num) ? null : num;
    };

    return {
      ...d,
      employment_rate_overall: parseNum(d.employment_rate_overall),
      employment_rate_ft_perm: parseNum(d.employment_rate_ft_perm),
      basic_monthly_mean: parseNum(d.basic_monthly_mean),
      basic_monthly_median: parseNum(d.basic_monthly_median),
      gross_monthly_mean: parseNum(d.gross_monthly_mean),
      gross_monthly_median: parseNum(d.gross_monthly_median),
      gross_mthly_25_percentile: parseNum(d.gross_mthly_25_percentile),
      gross_mthly_75_percentile: parseNum(d.gross_mthly_75_percentile),
    };
  });

  return (
    <main className="min-h-screen bg-[#FBF9F5]">
      <GESDashboard initialData={data} />
    </main>
  );
}

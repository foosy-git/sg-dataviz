import { Metadata } from 'next';
import PopulationDashboard from '@/components/demographics/PopulationDashboard';
import ErrorState from '@/components/ui/ErrorState';
import { getPopulationDashboardData } from '@/lib/populationData';

export const metadata: Metadata = {
  title: 'Population, Ageing & Spatial Atlas | SG DataViz',
  description:
    'Explore Singapore total population, Citizen/PR/Non-Resident composition, animated population pyramids, super-aged indicators, life expectancy, and GHS 2025 planning area demographics.',
};

export const dynamic = 'force-dynamic';

export default async function PopulationPage() {
  try {
    const data = await getPopulationDashboardData();
    if (!data || data.annualSeries.length === 0) {
      return <ErrorState />;
    }
    return <PopulationDashboard data={data} />;
  } catch (error) {
    console.error('Population page error:', error);
    return <ErrorState />;
  }
}

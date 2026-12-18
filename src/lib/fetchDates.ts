import { format, parseISO } from 'date-fns';
import { fetchDatastore, REVALIDATE } from './dataGov';

// Neutral fallback used only before a dataset's latest date has been fetched at least once.
const FALLBACK_LABEL = 'Live';

// In-memory cache of the latest known dates for each dataset.
// Updated dynamically whenever fresh data is successfully retrieved from data.gov.sg.
const lastKnownDates: Record<string, string> = {
  income: FALLBACK_LABEL,
  birth: FALLBACK_LABEL,
  population: FALLBACK_LABEL,
  hdb: FALLBACK_LABEL,
  coe: FALLBACK_LABEL,
  ges: FALLBACK_LABEL,
  climate: FALLBACK_LABEL,
  employment: FALLBACK_LABEL,
  transport: FALLBACK_LABEL
};

const CACHE_TTL_MS = REVALIDATE.fifteenMinutes * 1000;
let lastFetchedAt = 0;

export async function fetchDatasetDates() {
  if (lastFetchedAt > 0 && Date.now() - lastFetchedAt < CACHE_TTL_MS) {
    return { ...lastKnownDates };
  }

  const opts = { revalidate: REVALIDATE.fifteenMinutes, timeoutMs: 8000, retries: 2 };

  try {
    const [income, birth, population, coe, ges, climate, employment, transport, hdb] = await Promise.all([
      // 1. Household Income: Sort by Dollar (year) descending (shared with homeSnapshot)
      fetchDatastore('d_c74ebe613db891d25e4836aaf98d7a47', { limit: 5, sort: 'Dollar desc' }, opts),
      
      // 2. Birth Rates (TFR): Has year columns (shared with homeSnapshot)
      fetchDatastore('d_e39eeaeadb571c0d0725ef1eec48d166', { limit: 10 }, opts),

      // 3. Population & Ageing Indicators: Has year columns (shared with homeSnapshot)
      fetchDatastore('d_3d227e5d9fdec73f3bcadce671c333a6', { limit: 35 }, opts),
      
      // 4. COE Bidding: Sort by month descending
      fetchDatastore('d_69b3380ad7e51aff3a7dcc84eba52b8a', { limit: 1, sort: 'month desc' }, opts),
      
      // 5. Graduate Employment (GES): Sort by year descending
      fetchDatastore('d_3c55210de27fcccda2ed0c63fdd2b352', { limit: 1, sort: 'year desc' }, opts),
      
      // 6. Climate Surface Air Temperature: Sort by month descending
      fetchDatastore('d_755290a24afe70c8f9e8bcbf9f251573', { limit: 1, sort: 'month desc' }, opts),
      
      // 7. Resident Employment & Labour: Has year columns (shared with homeSnapshot)
      fetchDatastore('d_285a079d823a1cc22dffb9cac325f81a', { limit: 5 }, opts),
      
      // 8. Public Transport Ridership: Sort by year descending
      fetchDatastore('d_75248cf2fbf340de6a746dc91ec9223c', { limit: 1, sort: 'year desc' }, opts),
      
      // 9. HDB Resale Transactions: Sort by month descending
      fetchDatastore('d_8b84c4ee58e3cfc0ece0d773c8ca6abc', { limit: 1, sort: 'month desc' }, opts)
    ]);

    // Format helpers
    const formatMonth = (str?: string) => {
      if (!str) return null;
      try {
        return 'Latest: ' + format(parseISO(str + '-01'), 'MMM yyyy');
      } catch {
        return null;
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const extractColumnYears = (json: any): number[] => {
      if (!json?.result) return [];
      const keysFromRecords = json.result.records?.[0] ? Object.keys(json.result.records[0]) : [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const keysFromFields = json.result.fields ? json.result.fields.map((f: any) => f.id) : [];
      return [...keysFromRecords, ...keysFromFields]
        .map(Number)
        .filter(n => !isNaN(n) && n >= 1960 && n <= 2100);
    };

    // Update dynamically when response is successful
    const incomeYear = income?.result?.records?.[0]?.Dollar;
    if (incomeYear && !isNaN(Number(incomeYear))) {
      lastKnownDates.income = 'Latest: ' + incomeYear;
    }

    const birthYears = extractColumnYears(birth);
    if (birthYears.length > 0) {
      lastKnownDates.birth = 'Latest: ' + Math.max(...birthYears);
    }

    const popYears = extractColumnYears(population);
    if (popYears.length > 0) {
      lastKnownDates.population = 'Latest: ' + Math.max(...popYears);
    }

    const coeMonth = formatMonth(coe?.result?.records?.[0]?.month);
    if (coeMonth) {
      lastKnownDates.coe = coeMonth;
    }

    const gesYear = ges?.result?.records?.[0]?.year;
    if (gesYear && !isNaN(Number(gesYear))) {
      lastKnownDates.ges = 'Latest: ' + gesYear;
    }

    const climateMonth = formatMonth(climate?.result?.records?.[0]?.month);
    if (climateMonth) {
      lastKnownDates.climate = climateMonth;
    }

    const empYears = extractColumnYears(employment);
    if (empYears.length > 0) {
      lastKnownDates.employment = 'Latest: ' + Math.max(...empYears);
    }

    const transportYear = transport?.result?.records?.[0]?.year;
    if (transportYear && !isNaN(Number(transportYear))) {
      lastKnownDates.transport = 'Latest: ' + transportYear;
    }

    const hdbMonth = formatMonth(hdb?.result?.records?.[0]?.month);
    if (hdbMonth) {
      lastKnownDates.hdb = hdbMonth;
    }

    if ([income, birth, population, coe, ges, climate, employment, transport, hdb].some(Boolean)) {
      lastFetchedAt = Date.now();
    }

    return { ...lastKnownDates };
  } catch (e) {
    console.error('Error fetching dataset dates:', e);
    return { ...lastKnownDates };
  }
}

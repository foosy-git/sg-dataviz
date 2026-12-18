import { fetchDatastore, REVALIDATE } from './dataGov';

export const POPULATION_RESOURCE_IDS = {
  indicators: 'd_3d227e5d9fdec73f3bcadce671c333a6',
  pyramid: 'd_3cf667d761b4bdc6d4d3d3aeec37dea5',
  elderly: 'd_dd380a87c84d7bf73e1ca050b176370f',
  lifeExpectancy: 'd_af61b90018b8fabecabe8e93950e0223',
  ghs2025PlanningArea: 'd_c5001956eb3cba0d6805f7c28f53d4db',
} as const;

export interface PopulationYearPoint {
  year: number;
  totalPopulation: number | null;
  residentPopulation: number | null;
  citizenPopulation: number | null;
  prPopulation: number | null;
  nonResidentPopulation: number | null;
  totalGrowthPct: number | null;
  residentGrowthPct: number | null;
  populationDensity: number | null;
  sexRatio: number | null;
  medianAgeResident: number | null;
  medianAgeCitizen: number | null;
  oldAgeSupportRatio15_64: number | null;
  oldAgeSupportRatio20_64: number | null;
  oldAgeSupportRatioCitizen20_64: number | null;
  childDependencyRatio: number | null;
  oldAgeDependencyRatio: number | null;
  naturalIncrease: number | null;
  elderlyPct65Plus: number | null;
  elderlyPct65_74: number | null;
  elderlyPct75Plus: number | null;
  elderlyLabourForcePct: number | null;
  elderlyLivingAlonePct: number | null;
  elderlyLivingAloneCount: number | null;
  lifeExpTotal: number | null;
  lifeExpMale: number | null;
  lifeExpFemale: number | null;
  lifeExpAt65Total: number | null;
  lifeExpAt65Male: number | null;
  lifeExpAt65Female: number | null;
}

export type EthnicGroupKey = 'all' | 'chinese' | 'malays' | 'indians' | 'others';

export interface AgeCohortBand {
  ageGroup: string;
  male: number;
  female: number;
}

export interface EthnicSharePoint {
  year: number;
  chinesePct: number;
  malaysPct: number;
  indiansPct: number;
  othersPct: number;
}

export interface PlanningAreaDemographic {
  planningArea: string; // Uppercase URA planning area name matching sg.geojson
  displayName: string;
  total: number;
  males: number;
  females: number;
  youth0_14: number;
  working15_64: number;
  elderly65Plus: number;
  youthPct: number;
  elderlyPct: number;
  estimatedMedianAge: number;
}

export interface PopulationDashboardData {
  annualSeries: PopulationYearPoint[];
  pyramidYears: number[];
  pyramids: Record<EthnicGroupKey, Record<number, AgeCohortBand[]>>;
  ethnicShareSeries: EthnicSharePoint[];
  planningAreas: PlanningAreaDemographic[];
  latestYear: number;
}

function parseNum(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s === 'na' || s === 'n.a.' || s === '-') return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

const PYRAMID_BANDS = [
  '0 - 4 Years',
  '5 - 9 Years',
  '10 - 14 Years',
  '15 - 19 Years',
  '20 - 24 Years',
  '25 - 29 Years',
  '30 - 34 Years',
  '35 - 39 Years',
  '40 - 44 Years',
  '45 - 49 Years',
  '50 - 54 Years',
  '55 - 59 Years',
  '60 - 64 Years',
  '65 - 69 Years',
  '70 - 74 Years',
  '75 - 79 Years',
  '80 - 84 Years',
  '85 - 89 Years',
  '90 Years & Over',
] as const;

const GHS_AGE_BANDS: { key: string; low: number; high: number }[] = [
  { key: 'Total_0_4', low: 0, high: 5 },
  { key: 'Total_5_9', low: 5, high: 10 },
  { key: 'Total_10_14', low: 10, high: 15 },
  { key: 'Total_15_19', low: 15, high: 20 },
  { key: 'Total_20_24', low: 20, high: 25 },
  { key: 'Total_25_29', low: 25, high: 30 },
  { key: 'Total_30_34', low: 30, high: 35 },
  { key: 'Total_35_39', low: 35, high: 40 },
  { key: 'Total_40_44', low: 40, high: 45 },
  { key: 'Total_45_49', low: 45, high: 50 },
  { key: 'Total_50_54', low: 50, high: 55 },
  { key: 'Total_55_59', low: 55, high: 60 },
  { key: 'Total_60_64', low: 60, high: 65 },
  { key: 'Total_65_69', low: 65, high: 70 },
  { key: 'Total_70_74', low: 70, high: 75 },
  { key: 'Total_75_79', low: 75, high: 80 },
  { key: 'Total_80_84', low: 80, high: 85 },
  { key: 'Total_85_89', low: 85, high: 90 },
  { key: 'Total_90andOver', low: 90, high: 98 },
];

function estimateMedianAgeFromGhsRow(row: Record<string, unknown>, total: number): number {
  if (total <= 0) return 0;
  const half = total / 2;
  let cumulative = 0;
  for (const band of GHS_AGE_BANDS) {
    const count = parseNum(row[band.key]) ?? 0;
    if (cumulative + count >= half && count > 0) {
      const fraction = (half - cumulative) / count;
      return Number((band.low + fraction * (band.high - band.low)).toFixed(1));
    }
    cumulative += count;
  }
  return 45;
}

// In-memory cache to avoid redundant data.gov.sg hits during concurrent requests.
let cachedData: { data: PopulationDashboardData; fetchedAt: number } | null = null;
const MEMORY_TTL_MS = 60 * 60 * 1000;

export async function getPopulationDashboardData(): Promise<PopulationDashboardData | null> {
  if (cachedData && Date.now() - cachedData.fetchedAt < MEMORY_TTL_MS) {
    return cachedData.data;
  }

  const opts = { revalidate: REVALIDATE.daily, timeoutMs: 12_000, retries: 2 };

  const [indRes, pyrRes, eldRes, lifeRes, ghsRes] = await Promise.all([
    fetchDatastore(POPULATION_RESOURCE_IDS.indicators, { limit: 50 }, opts),
    fetchDatastore(POPULATION_RESOURCE_IDS.pyramid, { limit: 400 }, opts),
    fetchDatastore(POPULATION_RESOURCE_IDS.elderly, { limit: 70 }, opts),
    fetchDatastore(POPULATION_RESOURCE_IDS.lifeExpectancy, { limit: 20 }, opts),
    fetchDatastore(POPULATION_RESOURCE_IDS.ghs2025PlanningArea, { limit: 500 }, opts),
  ]);

  const indRecords = indRes?.result?.records ?? [];
  if (indRecords.length === 0) {
    return cachedData?.data ?? null;
  }

  // Helper to index wide SingStat tables (DataSeries -> row)
  const indexBySeries = (records: Record<string, unknown>[]) => {
    const map = new Map<string, Record<string, unknown>>();
    for (const r of records) {
      const name = typeof r.DataSeries === 'string' ? r.DataSeries.trim() : '';
      if (name && !map.has(name)) map.set(name, r);
    }
    return map;
  };

  const indMap = indexBySeries(indRecords);
  const eldRecords = eldRes?.result?.records ?? [];
  const lifeRecords = lifeRes?.result?.records ?? [];
  const lifeMap = indexBySeries(lifeRecords);

  // Extract all available years >= 1960 from indicators table
  const allYearsSet = new Set<number>();
  for (const key of Object.keys(indRecords[0])) {
    const y = Number(key);
    if (Number.isInteger(y) && y >= 1960 && y <= 2100) allYearsSet.add(y);
  }
  const allYears = Array.from(allYearsSet).sort((a, b) => a - b);

  // Elderly table has repeated sub-series names ("65 - 74 Years", "75 Years & Over") so pick by row order
  const findEldRow = (exact: string) =>
    eldRecords.find((r) => typeof r.DataSeries === 'string' && r.DataSeries.trim() === exact);
  const eld65PlusRow = findEldRow('Proportion Of Elderly Residents (65 Years & Over) Among Resident Population');
  const eld65PlusIdx = eld65PlusRow ? eldRecords.indexOf(eld65PlusRow) : -1;
  const eld65_74Row = eld65PlusIdx >= 0 ? eldRecords[eld65PlusIdx + 1] : undefined;
  const eld75PlusRow = eld65PlusIdx >= 0 ? eldRecords[eld65PlusIdx + 2] : undefined;
  const eldLabourRow = findEldRow('Proportion Of Elderly Residents (65 Years & Over) In Labour Force');
  const eldAlonePctRow = findEldRow(
    'Proportion Of Elderly Residents (65 Years & Over) In Resident Households Who Are Living In One-Person Household'
  );
  const eldAloneCountRow = findEldRow(
    'Number Of Elderly Residents (65 Years & Over) Who Are Living In One-Person Household'
  );

  const annualSeries: PopulationYearPoint[] = allYears.map((year) => {
    const yKey = String(year);
    const getInd = (series: string) => parseNum(indMap.get(series)?.[yKey]);
    const getLife = (series: string) => parseNum(lifeMap.get(series)?.[yKey]);

    return {
      year,
      totalPopulation: getInd('Total Population'),
      residentPopulation: getInd('Resident Population'),
      citizenPopulation: getInd('Singapore Citizen Population'),
      prPopulation: getInd('Permanent Resident Population'),
      nonResidentPopulation: getInd('Non-Resident Population'),
      totalGrowthPct: getInd('Total Population Growth'),
      residentGrowthPct: getInd('Resident Population Growth'),
      populationDensity: getInd('Population Density'),
      sexRatio: getInd('Sex Ratio'),
      medianAgeResident: getInd('Median Age Of Resident Population'),
      medianAgeCitizen: getInd('Median Age Of Citizen Population'),
      oldAgeSupportRatio15_64: getInd('Old-Age Support Ratio: Residents Aged 15-64 Years Per Resident Aged 65 Years & Over'),
      oldAgeSupportRatio20_64: getInd('Old-Age Support Ratio: Residents Aged 20-64 Years Per Resident Aged 65 Years & Over'),
      oldAgeSupportRatioCitizen20_64: getInd('Old-Age Support Ratio: Citizens Aged 20-64 Years Per Citizen Aged 65 Years & Over'),
      childDependencyRatio: getInd('Child Dependency Ratio: Residents Aged Under 15 Years Per Hundred Residents Aged 15-64 Years'),
      oldAgeDependencyRatio: getInd('Old-Age Dependency Ratio: Residents Aged 65 Years & Over Per Hundred Residents Aged 15-64 Years'),
      naturalIncrease: getInd('Resident Natural Increase'),
      elderlyPct65Plus: parseNum(eld65PlusRow?.[yKey]),
      elderlyPct65_74: parseNum(eld65_74Row?.[yKey]),
      elderlyPct75Plus: parseNum(eld75PlusRow?.[yKey]),
      elderlyLabourForcePct: parseNum(eldLabourRow?.[yKey]),
      elderlyLivingAlonePct: parseNum(eldAlonePctRow?.[yKey]),
      elderlyLivingAloneCount: parseNum(eldAloneCountRow?.[yKey]),
      lifeExpTotal: getLife('Total Life Expectancy At Birth (Residents)'),
      lifeExpMale: getLife('Male Life Expectancy At Birth (Residents)'),
      lifeExpFemale: getLife('Female Life Expectancy At Birth (Residents)'),
      lifeExpAt65Total: getLife('Total Life Expectancy At Age 65 Years (Residents)'),
      lifeExpAt65Male: getLife('Male Life Expectancy At Age 65 Years (Residents)'),
      lifeExpAt65Female: getLife('Female Life Expectancy At Age 65 Years (Residents)'),
    };
  });

  // Parse Population Pyramid dataset (blocks start at top-level rows with no leading spaces)
  const pyrRecords = pyrRes?.result?.records ?? [];
  const sectionRows = new Map<string, Record<string, Record<string, unknown>>>();
  let currentSection = '';

  for (const row of pyrRecords) {
    const rawLabel = typeof row.DataSeries === 'string' ? row.DataSeries : '';
    if (!rawLabel) continue;
    if (!rawLabel.startsWith(' ')) {
      currentSection = rawLabel.trim();
      sectionRows.set(currentSection, { __total: row });
    } else if (currentSection) {
      const group = sectionRows.get(currentSection);
      if (group) group[rawLabel.trim()] = row;
    }
  }

  const pyramidYearsSet = new Set<number>();
  if (pyrRecords.length > 0) {
    for (const k of Object.keys(pyrRecords[0])) {
      const y = Number(k);
      if (Number.isInteger(y) && y >= 1960 && y <= 2100) pyramidYearsSet.add(y);
    }
  }
  const pyramidYears = Array.from(pyramidYearsSet).sort((a, b) => a - b);

  const ethnicSectionMap: Record<EthnicGroupKey, { male: string; female: string }> = {
    all: { male: 'Total Male Residents', female: 'Total Female Residents' },
    chinese: { male: 'Total Male Chinese', female: 'Total Female Chinese' },
    malays: { male: 'Total Male Malays', female: 'Total Female Malays' },
    indians: { male: 'Total Male Indians', female: 'Total Female Indians' },
    others: { male: 'Other Ethnic Groups (Males)', female: 'Other Ethnic Groups (Females)' },
  };

  const pyramids: Record<EthnicGroupKey, Record<number, AgeCohortBand[]>> = {
    all: {},
    chinese: {},
    malays: {},
    indians: {},
    others: {},
  };

  for (const ethnicKey of Object.keys(ethnicSectionMap) as EthnicGroupKey[]) {
    const maleSec = sectionRows.get(ethnicSectionMap[ethnicKey].male);
    const femaleSec = sectionRows.get(ethnicSectionMap[ethnicKey].female);
    if (!maleSec || !femaleSec) continue;

    for (const y of pyramidYears) {
      const yKey = String(y);
      const bands: AgeCohortBand[] = [];
      for (const band of PYRAMID_BANDS) {
        const m = parseNum(maleSec[band]?.[yKey]);
        const f = parseNum(femaleSec[band]?.[yKey]);
        // Pre-1990 SingStat tables merge 80+ into "80 Years & Over" or "75 Years & Over"
        if (band === '80 - 84 Years' && m === null && f === null) {
          const m80Plus = parseNum(maleSec['80 Years & Over']?.[yKey]) ?? 0;
          const f80Plus = parseNum(femaleSec['80 Years & Over']?.[yKey]) ?? 0;
          if (m80Plus > 0 || f80Plus > 0) {
            bands.push({ ageGroup: '80+', male: m80Plus, female: f80Plus });
            break;
          }
          continue;
        }
        if (m === null && f === null) continue;
        bands.push({
          ageGroup: band.replace(' Years & Over', '+').replace(' Years', ''),
          male: m ?? 0,
          female: f ?? 0,
        });
      }
      if (bands.length > 0) {
        pyramids[ethnicKey][y] = bands;
      }
    }
  }

  // Ethnic composition share over time
  const totalResRow = sectionRows.get('Total Residents')?.__total;
  const totalChiRow = sectionRows.get('Total Chinese')?.__total;
  const totalMalRow = sectionRows.get('Total Malays')?.__total;
  const totalIndRow = sectionRows.get('Total Indians')?.__total;
  const totalOthRow = sectionRows.get('Other Ethnic Groups (Total)')?.__total;

  const ethnicShareSeries: EthnicSharePoint[] = [];
  if (totalResRow && totalChiRow && totalMalRow && totalIndRow && totalOthRow) {
    for (const y of pyramidYears) {
      const yKey = String(y);
      const tot = parseNum(totalResRow[yKey]);
      const chi = parseNum(totalChiRow[yKey]);
      const mal = parseNum(totalMalRow[yKey]);
      const ind = parseNum(totalIndRow[yKey]);
      const oth = parseNum(totalOthRow[yKey]);
      if (tot && tot > 0 && chi !== null && mal !== null && ind !== null && oth !== null) {
        ethnicShareSeries.push({
          year: y,
          chinesePct: Number(((chi / tot) * 100).toFixed(1)),
          malaysPct: Number(((mal / tot) * 100).toFixed(1)),
          indiansPct: Number(((ind / tot) * 100).toFixed(1)),
          othersPct: Number(((oth / tot) * 100).toFixed(1)),
        });
      }
    }
  }

  // Parse GHS 2025 Planning Area totals (rows ending in " - Total")
  const ghsRecords = ghsRes?.result?.records ?? [];
  const planningAreas: PlanningAreaDemographic[] = [];

  for (const row of ghsRecords) {
    const label = typeof row.Number === 'string' ? row.Number.trim() : '';
    if (!label.endsWith(' - Total')) continue;
    const displayName = label.replace(/ - Total$/, '').trim();
    const total = parseNum(row.Total_Total) ?? 0;
    if (total <= 0) continue;

    const males = parseNum(row.Males_Total) ?? 0;
    const females = parseNum(row.Females_Total) ?? 0;
    const youth0_14 =
      (parseNum(row.Total_0_4) ?? 0) +
      (parseNum(row.Total_5_9) ?? 0) +
      (parseNum(row.Total_10_14) ?? 0);
    const elderly65Plus =
      (parseNum(row.Total_65_69) ?? 0) +
      (parseNum(row.Total_70_74) ?? 0) +
      (parseNum(row.Total_75_79) ?? 0) +
      (parseNum(row.Total_80_84) ?? 0) +
      (parseNum(row.Total_85_89) ?? 0) +
      (parseNum(row.Total_90andOver) ?? 0);
    const working15_64 = Math.max(0, total - youth0_14 - elderly65Plus);

    planningAreas.push({
      planningArea: displayName.toUpperCase(),
      displayName,
      total,
      males,
      females,
      youth0_14,
      working15_64,
      elderly65Plus,
      youthPct: Number(((youth0_14 / total) * 100).toFixed(1)),
      elderlyPct: Number(((elderly65Plus / total) * 100).toFixed(1)),
      estimatedMedianAge: estimateMedianAgeFromGhsRow(row, total),
    });
  }

  planningAreas.sort((a, b) => b.total - a.total);

  const latestYear = allYears[allYears.length - 1] ?? 2026;

  const result: PopulationDashboardData = {
    annualSeries,
    pyramidYears,
    pyramids,
    ethnicShareSeries,
    planningAreas,
    latestYear,
  };

  cachedData = { data: result, fetchedAt: Date.now() };
  return result;
}

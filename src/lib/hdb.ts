import { HdbRecord, HdbRecordRaw, HdbResaleIndexPoint, HdbAnnualTrendPoint } from "@/types/hdb";

const SQM_TO_SQFT = 10.7639;

export function normalizeHdbData(raw: HdbRecordRaw[]): HdbRecord[] {
  return raw.map((record, index) => {
    const floorAreaSqm = Number(record.floor_area_sqm);
    const resalePrice = Number(record.resale_price);
    const leaseCommenceDate = Number(record.lease_commence_date);
    
    // Parse month (YYYY-MM)
    const [yearStr] = record.month.split('-');
    const transactionYear = Number(yearStr);
    
    // Parse or calculate remaining lease
    let remainingLeaseYears = 0;
    if (record.remaining_lease) {
      const leaseStr = String(record.remaining_lease).toLowerCase();
      // Example formats: "61 years 04 months", "61"
      const yearsMatch = leaseStr.match(/(\d+)\s*year/);
      const monthsMatch = leaseStr.match(/(\d+)\s*month/);
      
      if (yearsMatch) {
        remainingLeaseYears = parseInt(yearsMatch[1], 10);
        if (monthsMatch) {
          remainingLeaseYears += parseInt(monthsMatch[1], 10) / 12;
        }
      } else if (!isNaN(Number(leaseStr))) {
        remainingLeaseYears = Number(leaseStr);
      } else {
         remainingLeaseYears = 99 - (transactionYear - leaseCommenceDate);
      }
    } else {
      // Pre-2015 data doesn't have remaining_lease
      remainingLeaseYears = 99 - (transactionYear - leaseCommenceDate);
    }
    
    const floorAreaSqft = floorAreaSqm * SQM_TO_SQFT;
    
    return {
      id: `${record.month}-${record.block}-${record.street_name}-${record.storey_range}-${index}`.replace(/\s+/g, '-'),
      month: record.month,
      year: transactionYear,
      town: record.town,
      flatType: record.flat_type,
      block: record.block,
      streetName: record.street_name,
      storeyRange: record.storey_range,
      floorAreaSqm,
      floorAreaSqft,
      flatModel: record.flat_model,
      leaseCommenceDate,
      remainingLeaseYears,
      resalePrice,
      pricePerSqm: resalePrice / floorAreaSqm,
      pricePerSqft: resalePrice / floorAreaSqft,
    };
  });
}

import fs from 'fs';
import path from 'path';
import { downloadDatasetCsv, fetchDatastoreRecords } from './dataGov';

/* -------------------------------------------------------------------------- */
/*  HDB resale transactions (Jan 2017 → latest)                               */
/* -------------------------------------------------------------------------- */
//
// Source of truth is the full dataset CSV from data.gov.sg (initiate/poll
// download API). It is held in memory for HDB_MEMORY_TTL_MS and persisted to
// an on-disk snapshot so that:
//   * a fresh VM / container self-heals on first request (no manual file copy),
//   * restarts serve the snapshot instantly while refreshing in the background,
//   * data.gov.sg outages fall back to the last good snapshot (+ datastore top-up).

export const HDB_RESALE_DATASET_ID = 'd_8b84c4ee58e3cfc0ece0d773c8ca6abc';
const HDB_MEMORY_TTL_MS = 60 * 60 * 1000; // 1 hour
const MIN_VALID_ROWS = 10_000; // sanity check against truncated downloads

const SNAPSHOT_DIR = path.join(process.cwd(), 'data');
const SNAPSHOT_CSV = path.join(SNAPSHOT_DIR, 'hdb-resale.csv');
// Legacy hand-copied snapshot used before this loader existed (read-only fallback).
const LEGACY_JSON = path.join(process.cwd(), 'public', 'hdb-data-until-aug2026-full.json');

export type HdbDataSource = 'live-download' | 'snapshot' | 'legacy-snapshot' | 'datastore-topup' | 'none';

interface HdbCache {
  records: HdbRecord[];
  fetchedAt: number;
  source: HdbDataSource;
}

let hdbCache: HdbCache | null = null;
let refreshInFlight: Promise<HdbCache | null> | null = null;

function parseRemainingLease(rawLease: string | number | undefined, transactionYear: number, leaseCommenceDate: number): number {
  if (rawLease !== undefined && rawLease !== null && rawLease !== '') {
    const leaseStr = String(rawLease).toLowerCase();
    const yearsMatch = leaseStr.match(/(\d+)\s*year/);
    const monthsMatch = leaseStr.match(/(\d+)\s*month/);
    if (yearsMatch) {
      let yrs = parseInt(yearsMatch[1], 10);
      if (monthsMatch) yrs += parseInt(monthsMatch[1], 10) / 12;
      return yrs;
    }
    const asNum = Number(leaseStr);
    if (!isNaN(asNum)) return asNum;
  }
  return 99 - (transactionYear - leaseCommenceDate);
}

function splitCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

/**
 * Single-pass CSV → HdbRecord[] parser with string interning.
 * Avoids allocating an intermediate 200k-object raw array so the full 2017+
 * dataset fits comfortably inside Cloud Run's 512 MiB memory limit.
 */
function parseCsvToRecords(csv: string): HdbRecord[] {
  const len = csv.length;
  const lineEnd = csv.indexOf('\n');
  if (lineEnd === -1) return [];

  const headerLine = csv.slice(0, lineEnd).replace(/\r$/, '').replace(/^\uFEFF/, '');
  const headers = splitCsvLine(headerLine).map((h) => h.trim());
  const col = (name: string) => headers.indexOf(name);

  const iMonth = col('month');
  const iTown = col('town');
  const iFlatType = col('flat_type');
  const iBlock = col('block');
  const iStreet = col('street_name');
  const iStorey = col('storey_range');
  const iArea = col('floor_area_sqm');
  const iModel = col('flat_model');
  const iLeaseStart = col('lease_commence_date');
  const iRemLease = col('remaining_lease');
  const iPrice = col('resale_price');

  if (iMonth === -1 || iPrice === -1) return [];

  const pool = new Map<string, string>();
  const intern = (s: string): string => {
    const existing = pool.get(s);
    if (existing !== undefined) return existing;
    pool.set(s, s);
    return s;
  };

  const records: HdbRecord[] = [];
  let pos = lineEnd + 1;
  let index = 0;

  while (pos < len) {
    let next = csv.indexOf('\n', pos);
    if (next === -1) next = len;
    const end = next > pos && csv.charCodeAt(next - 1) === 13 ? next - 1 : next;
    if (end > pos) {
      const cols = splitCsvLine(csv.slice(pos, end));
      const monthRaw = cols[iMonth];
      const priceRaw = cols[iPrice];
      if (monthRaw && priceRaw) {
        const floorAreaSqm = Number(cols[iArea]);
        const resalePrice = Number(priceRaw);
        const leaseCommenceDate = Number(cols[iLeaseStart]);
        const transactionYear = parseInt(monthRaw.slice(0, 4), 10);
        const remainingLeaseYears = parseRemainingLease(
          iRemLease !== -1 ? cols[iRemLease] : undefined,
          transactionYear,
          leaseCommenceDate
        );
        const floorAreaSqft = floorAreaSqm * SQM_TO_SQFT;

        records.push({
          id: String(index++),
          month: intern(monthRaw),
          year: transactionYear,
          town: intern(cols[iTown] || ''),
          flatType: intern(cols[iFlatType] || ''),
          block: intern(cols[iBlock] || ''),
          streetName: intern(cols[iStreet] || ''),
          storeyRange: intern(cols[iStorey] || ''),
          floorAreaSqm,
          floorAreaSqft,
          flatModel: intern(cols[iModel] || ''),
          leaseCommenceDate,
          remainingLeaseYears,
          resalePrice,
          pricePerSqm: resalePrice / floorAreaSqm,
          pricePerSqft: resalePrice / floorAreaSqft,
        });
      }
    }
    pos = next + 1;
  }

  return records;
}

function maxMonth(records: { month: string }[]): string {
  let max = '';
  for (const r of records) if (r.month > max) max = r.month;
  return max;
}

function readSnapshotFromDisk(): HdbCache | null {
  const override = process.env.HDB_SNAPSHOT_PATH;
  const candidates: { file: string; kind: 'csv' | 'json'; source: HdbDataSource }[] = [
    ...(override ? [{ file: override, kind: override.endsWith('.json') ? 'json' as const : 'csv' as const, source: 'snapshot' as const }] : []),
    { file: SNAPSHOT_CSV, kind: 'csv', source: 'snapshot' },
    { file: LEGACY_JSON, kind: 'json', source: 'legacy-snapshot' },
  ];

  for (const { file, kind, source } of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, 'utf8');
      const records: HdbRecord[] = kind === 'csv'
        ? parseCsvToRecords(text)
        : normalizeHdbData(JSON.parse(text) as HdbRecordRaw[]);
      if (!Array.isArray(records) || records.length === 0) continue;
      return {
        records,
        fetchedAt: fs.statSync(file).mtimeMs,
        source,
      };
    } catch (err) {
      console.error(`[hdb] failed to read snapshot ${file}:`, err);
    }
  }
  return null;
}

function writeSnapshotToDisk(csv: string) {
  // On Cloud Run, the container filesystem is in-memory tmpfs; writing a ~30 MB
  // CSV snapshot there consumes RAM against the 512 MiB container limit.
  if (process.env.K_SERVICE) return;
  try {
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    const tmp = `${SNAPSHOT_CSV}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, csv, 'utf8');
    fs.renameSync(tmp, SNAPSHOT_CSV); // atomic replace
  } catch (err) {
    console.warn('[hdb] could not persist snapshot (continuing with in-memory data):', err);
  }
}

/** Fetch only months newer than `base` from the datastore API and merge them in. */
async function topUpFromDatastore(base: HdbRecord[]): Promise<HdbRecord[]> {
  const latestKnown = maxMonth(base);
  const recent = await fetchDatastoreRecords<HdbRecordRaw>(
    HDB_RESALE_DATASET_ID,
    { sort: 'month desc', limit: 5000 },
    { noStore: true, timeoutMs: 15_000, retries: 1 }
  );
  const newer = normalizeHdbData(recent).filter((r) => !latestKnown || r.month > latestKnown);
  return newer.length ? [...newer, ...base] : base;
}

async function refreshHdbData(): Promise<HdbCache | null> {
  const csv = await downloadDatasetCsv(HDB_RESALE_DATASET_ID);
  if (csv) {
    const records = parseCsvToRecords(csv);
    if (records.length >= MIN_VALID_ROWS) {
      hdbCache = { records, fetchedAt: Date.now(), source: 'live-download' };
      writeSnapshotToDisk(csv);
      console.info(`[hdb] refreshed ${records.length} records (latest ${maxMonth(records)})`);
      return hdbCache;
    }
    console.warn(`[hdb] downloaded CSV looked truncated (${records.length} rows); ignoring`);
  }

  // Full download failed: keep whatever we have, topped up with the newest months.
  const base = hdbCache?.records ?? readSnapshotFromDisk()?.records ?? [];
  const merged = await topUpFromDatastore(base);
  if (merged.length === 0) return hdbCache;
  hdbCache = {
    records: merged,
    // Retry the full download sooner (10 min) rather than waiting a full TTL.
    fetchedAt: Date.now() - HDB_MEMORY_TTL_MS + 10 * 60 * 1000,
    source: merged === base ? (hdbCache?.source ?? 'snapshot') : 'datastore-topup',
  };
  return hdbCache;
}

function triggerRefresh(): Promise<HdbCache | null> {
  if (!refreshInFlight) {
    refreshInFlight = refreshHdbData()
      .catch((err) => {
        console.error('[hdb] refresh failed:', err);
        return hdbCache;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

/**
 * Returns every HDB resale transaction (2017+). Uses stale-while-revalidate:
 * only the very first request on a machine with no snapshot waits for the download.
 */
export async function getAllHdbRecords(): Promise<{ records: HdbRecord[]; fetchedAt: number; source: HdbDataSource }> {
  if (!hdbCache) {
    hdbCache = readSnapshotFromDisk();
  }

  if (hdbCache) {
    if (Date.now() - hdbCache.fetchedAt > HDB_MEMORY_TTL_MS) void triggerRefresh();
    return hdbCache;
  }

  const fresh = await triggerRefresh();
  return fresh ?? { records: [], fetchedAt: Date.now(), source: 'none' };
}

let cachedResaleIndexData: { data: HdbResaleIndexPoint[]; fetchedAt: number } | null = null;
let cachedAnnualTrendData: HdbAnnualTrendPoint[] | null = null;

const HDB_RPI_RESOURCE_ID = 'd_14f63e595975691e7c24a27ae4c07c79';
const RPI_MEMORY_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours (dataset is quarterly)

function readBundledResaleIndex(): HdbResaleIndexPoint[] {
  try {
    const filePath = path.join(process.cwd(), 'public', 'hdb_resale_index.json');
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.warn('Error reading local hdb_resale_index.json:', err);
  }
  return [];
}

/**
 * Quarterly HDB Resale Price Index (1Q2009 = 100).
 * Live data.gov.sg first (so new quarters appear automatically), falling back to
 * the bundled `public/hdb_resale_index.json` snapshot if the API is unavailable.
 */
export async function getHdbResaleIndexData(): Promise<HdbResaleIndexPoint[]> {
  if (cachedResaleIndexData && Date.now() - cachedResaleIndexData.fetchedAt < RPI_MEMORY_TTL_MS) {
    return cachedResaleIndexData.data;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = await fetchDatastoreRecords<any>(HDB_RPI_RESOURCE_ID, { limit: 1000 }, { revalidate: 86400 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const records = raw.filter((r: any) => r.quarter && r.index).sort((a: any, b: any) => a.quarter.localeCompare(b.quarter));

  if (records.length > 0) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: HdbResaleIndexPoint[] = records.map((r: any, idx: number) => {
      const indexVal = parseFloat(r.index);
      let yoy: number | null = null;
      let qoq: number | null = null;
      if (idx >= 4) {
        const prevYear = parseFloat(records[idx - 4].index);
        yoy = parseFloat((((indexVal - prevYear) / prevYear) * 100).toFixed(2));
      }
      if (idx >= 1) {
        const prevQ = parseFloat(records[idx - 1].index);
        qoq = parseFloat((((indexVal - prevQ) / prevQ) * 100).toFixed(2));
      }
      return {
        quarter: r.quarter,
        year: parseInt(r.quarter.split('-')[0], 10),
        index: indexVal,
        yoy,
        qoq
      };
    });
    cachedResaleIndexData = { data, fetchedAt: Date.now() };
    return data;
  }

  // Live fetch failed: serve last good in-memory copy, else the bundled snapshot.
  if (cachedResaleIndexData) return cachedResaleIndexData.data;
  const bundled = readBundledResaleIndex();
  if (bundled.length) {
    // Cache briefly so we retry the live API in ~10 minutes rather than every request.
    cachedResaleIndexData = { data: bundled, fetchedAt: Date.now() - RPI_MEMORY_TTL_MS + 10 * 60 * 1000 };
  }
  return bundled;
}

export function getHdbAnnualTrendData(): HdbAnnualTrendPoint[] {
  if (cachedAnnualTrendData) {
    return cachedAnnualTrendData;
  }
  try {
    const filePath = path.join(process.cwd(), 'public', 'hdb_historical_avg.json');
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const fileContents = fs.readFileSync(filePath, 'utf8');
    const rawMap: Record<string, number> = JSON.parse(fileContents);
    const sortedYears = Object.keys(rawMap).map(Number).sort((a, b) => a - b);
    
    cachedAnnualTrendData = sortedYears.map((year, idx) => {
      const avg = rawMap[year.toString()];
      let yoyChangePercent: number | null = null;
      if (idx > 0) {
        const prevAvg = rawMap[sortedYears[idx - 1].toString()];
        if (prevAvg) {
          yoyChangePercent = parseFloat((((avg - prevAvg) / prevAvg) * 100).toFixed(2));
        }
      }
      return {
        year,
        averagePrice: avg,
        yoyChangePercent
      };
    });
    return cachedAnnualTrendData;
  } catch (err) {
    console.error('Error reading hdb_historical_avg.json:', err);
    return [];
  }
}

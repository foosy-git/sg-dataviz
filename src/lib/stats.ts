/**
 * Shared statistical helpers.
 *
 * AGENTS.md §5A: anything labelled "Median" must be a true 50th percentile,
 * never an arithmetic mean. Keep these helpers pure so they can be used from
 * both server routes and client components.
 */

/** True median of a numeric array. Does not mutate the input. Returns 0 for empty input. */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export interface PricedRecord {
  month: string;
  resalePrice: number;
  town?: string;
  flatType?: string;
}

export interface MonthlyMedianPoint {
  month: string;
  medianPrice: number;
  volume: number;
  // Dynamic keys: one per town and per flat type, holding that segment's median price.
  [segment: string]: string | number;
}

/**
 * Groups transactions by month and returns the true median resale price for the
 * whole month plus a median for every town and flat type present in that month.
 * Output is sorted chronologically.
 */
export function monthlyMedianTrend(records: PricedRecord[]): MonthlyMedianPoint[] {
  const byMonth = new Map<string, { all: number[]; segments: Map<string, number[]> }>();

  for (const r of records) {
    let bucket = byMonth.get(r.month);
    if (!bucket) {
      bucket = { all: [], segments: new Map() };
      byMonth.set(r.month, bucket);
    }
    bucket.all.push(r.resalePrice);

    for (const key of [r.town, r.flatType]) {
      if (!key) continue;
      const seg = bucket.segments.get(key);
      if (seg) seg.push(r.resalePrice);
      else bucket.segments.set(key, [r.resalePrice]);
    }
  }

  return Array.from(byMonth.entries())
    .map(([month, bucket]) => {
      const point: MonthlyMedianPoint = {
        month,
        medianPrice: median(bucket.all),
        volume: bucket.all.length,
      };
      bucket.segments.forEach((prices, key) => {
        point[key] = median(prices);
      });
      return point;
    })
    .sort((a, b) => a.month.localeCompare(b.month));
}

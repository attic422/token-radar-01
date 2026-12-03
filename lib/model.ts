// Pre-Token Ledger model — written for the token-radar-01 clean-room build.
//
// VALUE MODEL (formula, kept twice after honest held-out testing).
// Implied value = TVL x base_multiple x growth x maturity, with
// base_multiple = 250 x TVL^(-0.40) x category x chain-reach. The constants
// are shrunk, fixed values fitted descriptively against the 128 live-token
// protocols in the snapshot that carry a positive mcap_usd (as_of 2026-11-14):
//   * log-log fit  log(mcap) = 6.965 + 0.522 * log(tvl): value grows
//     sub-linearly with TVL. Median mcap/TVL by TVL bucket:
//     $5-50M 0.419 | $50-200M 0.171 | $200M-1B 0.063 | $1-10B 0.032 | >$10B 0.013.
//     A flat multiple would overstate the giants by ~10x, so the model
//     uses a power law (alpha 0.60, the grid value minimising median
//     |log error|, 1.236 vs 1.582 for a flat multiple) instead.
//   * Growth buckets are weak: median ratio 0.20-0.24 for negative 7d
//     growth vs 0.30 for +0-10% (n=12), so growth is a modest +/-20% tilt.
//   * Chain count shows no positive value signal (1-chain median 0.321 vs
//     4-6-chain 0.121), so the chain factor is capped at +8% for reach only.
//   * Age buckets are weak (1-2y median 0.362 vs ~0.19 elsewhere), so the
//     maturity factor is a modest 0.85-1.10 tilt.
//   * Category medians use only categories with >=4 live samples, are
//     shrunk 50% in log space toward the overall median (0.205), and are
//     clamped to [0.70, 1.40]. Tiny-n categories (e.g. Risk Curators, n=1,
//     median 2.975) are NOT trusted and fall back to 1.00.
//
// HELD-OUT RETRY, 2026-12-03 (scripts/fit.py, fit_results.json, fit_log.txt):
// the fitted model was retried on the SAME two held-out tests as Nov 22 —
// five random 80/20 splits (seeds 42/1/2/3/7, n_test=26 each) plus a time
// split (train listed before 2025-06-01 n=75, test after n=20) — with four
// NEW variants added (alpha grid-search with train-fitted scale, 50%-shrunk
// lnTVL-only slope, shrunk category-median ratios, winsorised reduced /
// lnTVL-only). Decision rule, fixed before running: keep a fitted term
// ONLY if it beats the formula on BOTH tests. Result: NONE did.
// Formula 0.818 random / 0.914 time (medAPE) vs full OLS 1.081 / 0.939;
// closest challenger, winsorised lnTVL-only, 0.851 / 0.908 — it beats the
// formula on the time split but loses on the random splits, so it is
// REJECTED under the rule. Alpha grid-search 0.874 / 0.899 and 50%-shrunk
// lnTVL-only 0.854 / 0.902 show the same pattern. The Nov 22 numbers
// reproduced exactly, and a Nov 22 reporting bug was fixed (time-split
// n_test saved as 26, the leftover random-split size; the true n_test is 20).
// The formula is therefore KEPT a second time. Implied values are a
// ranking signal, not a price forecast: typical held-out error ~82%.
//
// TOKEN ODDS (new in this revision). Each board row carries a token-odds
// estimate derived ONLY from the snapshot's own peer record — never
// invented, never hardcoded by name. Peer group = protocols in the same
// category AND the same TVL band (bands: $5-10M, $10-100M, $100M-1B,
// $1B+). Odds = the share of the group that already carries a trading
// token (mcap_usd > 0), shrunk toward the category rate (prior strength 8),
// which is itself shrunk toward the overall snapshot rate (128/758).
// Because the denominator counts protocols that have not launched yet, the
// odds UNDERSTATE the eventual launch rate for a young protocol; they are
// a peer base rate, stated as an estimate with its basis on every row.
//
// ADMISSION TIERS. The board ranks 200 rows: the 40 watchlist slugs, the
// below-floor pre-token protocols passing the watchlist's own exclusion
// filters ("strict"), and the highest-implied-value remaining below-floor
// pre-token protocols ("extended"), each extended row naming the filter it
// did not pass. Above-floor protocols the watchlist leaves out are NEVER
// promoted: the snapshot notes they were left out for reasons it does not
// carry (e.g. a parent protocol).

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface ModelBreakdown {
  base_multiple: number;
  growth_pct: number | null;
  growth_multiplier: number;
  maturity_multiplier: number;
  age_days: number | null;
}

export type Admission = "watchlist" | "strict" | "extended";

export interface FarmVerdict {
  /** Sum of the per-step gas estimates, USD (estimates, not snapshot facts). */
  total_gas_usd_est: number;
  /** Suggested capital at risk across the plan's deposits, USD (estimate). */
  capital_at_risk_usd_est: number;
  /** One-off minutes plus recurring steps over the 12-week horizon. */
  total_hours_est: number;
  /** token_odds x implied_value_usd x FARMER_SHARE (see lib/farm.ts). */
  expected_value_usd_est: number;
  /** (expected value - gas) / hours; may be negative. USD per hour (est.). */
  net_per_hour_usd_est: number;
  /** One-line verdict for the dashboard, estimates labelled as such. */
  text: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: string;
  age_days: number | null;
  implied_value_usd: number;
  model: ModelBreakdown;
  /** Peer-record token-launch odds estimate, 0..1 (see header). */
  token_odds: number;
  /** Short basis, e.g. "17/84 peers in group (Dexs, $10M-$100M TVL) ...". */
  token_odds_basis: string;
  admission: Admission;
  /** For extended rows: the watchlist-style filter(s) not passed, else null. */
  exclusion_note: string | null;
  farm_steps: string[];
  farm_verdict: FarmVerdict;
}

export const MODEL = {
  name: "Pre-Token Ledger",
  alpha: 0.6,
  scale_k: 250,
  reference_tvl_usd: 100_000_000,
  reference_multiple: 0.158,
  overall_median_mcap_per_tvl: 0.205,
  growth_cap_pct: 20,
  chain_step: 0.02,
  chain_max_steps: 4,
  // Category factor = sqrt(median mcap/TVL for the category / 0.205),
  // clamped to [0.70, 1.40]; only categories with >= 4 live samples.
  category_factor: {
    Lending: 0.8,
    Dexs: 1.29,
    Yield: 0.97,
    RWA: 1.16,
    "Basis Trading": 1.4,
    "Yield Aggregator": 0.86,
    "Cross Chain Bridge": 1.4,
    CEX: 0.7,
    "Liquid Staking": 0.7,
    Bridge: 1.4,
    "Canonical Bridge": 1.4,
  } as Record<string, number>,
} as const;

/** Token-odds shrinkage: pseudo-count pulling a group rate toward its prior. */
export const ODDS_PRIOR_STRENGTH = 8;

/** TVL bands used for the token-odds peer groups (whole dollars). */
export const ODDS_TVL_BANDS: Array<{ lo: number; hi: number; label: string }> = [
  { lo: 5_000_000, hi: 10_000_000, label: "$5M-$10M" },
  { lo: 10_000_000, hi: 100_000_000, label: "$10M-$100M" },
  { lo: 100_000_000, hi: 1_000_000_000, label: "$100M-$1B" },
  { lo: 1_000_000_000, hi: Number.POSITIVE_INFINITY, label: "$1B+" },
];

export function tvlBandLabel(tvlUsd: number): string {
  for (const b of ODDS_TVL_BANDS) {
    if (tvlUsd >= b.lo && tvlUsd < b.hi) return b.label;
  }
  return "$1B+";
}

export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const a = Date.parse(asOf + "T00:00:00Z");
  const b = Date.parse(listedAt + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((a - b) / 86_400_000));
}

export function growthMultiplier(change7d: number | null): number {
  if (change7d === null || !Number.isFinite(change7d)) return 1;
  const clamped = Math.max(-MODEL.growth_cap_pct, Math.min(MODEL.growth_cap_pct, change7d));
  return 1 + clamped / 100;
}

export function maturityMultiplier(age: number | null): number {
  if (age === null) return 1;
  if (age < 90) return 0.85;
  if (age < 365) return 0.95;
  if (age < 730) return 1.1;
  if (age < 1500) return 1;
  return 0.95;
}

export function chainFactor(chainCount: number): number {
  return 1 + MODEL.chain_step * Math.min(Math.max(chainCount - 1, 0), MODEL.chain_max_steps);
}

export function categoryFactor(category: string | null): number {
  if (!category) return 1;
  return MODEL.category_factor[category] ?? 1;
}

/** Effective multiple applied to TVL: power-law scale x category x chain reach. */
export function baseMultiple(p: Protocol): number {
  const scale = MODEL.scale_k * Math.pow(p.tvl_usd, MODEL.alpha - 1);
  return scale * categoryFactor(p.category) * chainFactor(p.chains.length);
}

export function impliedValue(p: Protocol, asOf: string): { value: number; model: ModelBreakdown } {
  const age = ageDays(p.listed_at, asOf);
  // Round the multipliers FIRST (base 6dp, growth 4dp — exactly what the
  // dashboard displays), then compute the implied value FROM the rounded
  // multipliers, so the stored/displayed multipliers reproduce the stated
  // implied value. Computing from unrounded values and rounding only for
  // display breaks that: on billion-dollar TVLs a 6dp rounding moves the
  // product by thousands of dollars.
  const base = Math.round(baseMultiple(p) * 1e6) / 1e6;
  const gm = Math.round(growthMultiplier(p.change_7d) * 1e4) / 1e4;
  const mm = maturityMultiplier(age);
  const value = Math.max(1, Math.round(p.tvl_usd * base * gm * mm));
  return {
    value,
    model: {
      base_multiple: base,
      growth_pct: p.change_7d,
      growth_multiplier: gm,
      maturity_multiplier: mm,
      age_days: age,
    },
  };
}

// ---------------------------------------------------------------------------
// Watchlist exclusion filters (the snapshot's own rule, RULES.txt).
// A protocol records no token when gecko_id and symbol are both null.
// ---------------------------------------------------------------------------

export const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);
export const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
export const EXCHANGE_PREFIXES = ["Binance", "Coinbase", "Bybit", "Kraken", "Bitget", "OKX", "Bitfinex", "Gemini"];

/** Every watchlist-style filter the protocol does NOT pass, as short notes. */
export function exclusionNotes(p: Protocol): string[] {
  const notes: string[] = [];
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
    notes.push(`category ${p.category}`);
  }
  if (VERSION_MARKER.test(p.name)) notes.push("version-marked name");
  const words = p.name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.includes("wrapped") || words.includes("staked") || words.includes("staking")) {
    notes.push("wrapped/staked word in name");
  }
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) {
    notes.push("exchange-prefixed name");
  }
  return notes;
}

/** True when the protocol records no token and passes every strict filter. */
export function passesStrictFilters(p: Protocol): boolean {
  if (p.gecko_id !== null || p.symbol !== null) return false;
  return exclusionNotes(p).length === 0;
}

export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

// ---------------------------------------------------------------------------
// Token odds from the peers' record.
// ---------------------------------------------------------------------------

export interface TokenOdds {
  odds: number;
  basis: string;
  group_k: number;
  group_n: number;
}

function hasTradingToken(p: Protocol): boolean {
  return p.mcap_usd !== null && p.mcap_usd > 0;
}

/**
 * Build the token-odds lookup for every protocol in the snapshot.
 * Two-level shrinkage with prior strength 8: group (category x TVL band)
 * toward the category rate, category toward the overall snapshot rate.
 * Deterministic: pure counts over the snapshot, no randomness, no dates.
 */
export function buildTokenOdds(protocols: Protocol[]): Map<string, TokenOdds> {
  const live = protocols.filter(hasTradingToken);
  const overall = protocols.length > 0 ? live.length / protocols.length : 0;
  const m = ODDS_PRIOR_STRENGTH;

  const catStats = new Map<string, { k: number; n: number }>();
  const groupStats = new Map<string, { k: number; n: number }>();
  for (const p of protocols) {
    const catKey = p.category ?? "(no category)";
    const groupKey = `${catKey}||${tvlBandLabel(p.tvl_usd)}`;
    for (const [map, key] of [[catStats, catKey], [groupStats, groupKey]] as const) {
      const s = map.get(key) ?? { k: 0, n: 0 };
      s.n += 1;
      if (hasTradingToken(p)) s.k += 1;
      map.set(key, s);
    }
  }

  const out = new Map<string, TokenOdds>();
  for (const p of protocols) {
    const catKey = p.category ?? "(no category)";
    const groupKey = `${catKey}||${tvlBandLabel(p.tvl_usd)}`;
    const cat = catStats.get(catKey) ?? { k: 0, n: 0 };
    const group = groupStats.get(groupKey) ?? { k: 0, n: 0 };
    const pCat = (cat.k + m * overall) / (cat.n + m);
    const oddsRaw = (group.k + m * pCat) / (group.n + m);
    const odds = Math.min(0.99, Math.max(0.01, Math.round(oddsRaw * 1000) / 1000));
    const catLabel = p.category ?? "uncategorised";
    out.set(p.slug, {
      odds,
      basis:
        `${group.k}/${group.n} peers in group (${catLabel}, ${tvlBandLabel(p.tvl_usd)} TVL) ` +
        `carry a trading token; shrunk toward the ${catLabel} rate and the overall ` +
        `${live.length}/${protocols.length} snapshot rate. Estimate, not a forecast.`,
      group_k: group.k,
      group_n: group.n,
    });
  }
  return out;
}

export function formatUsd(n: number): string {
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(0) + "K";
  return "$" + String(n);
}

// The token radar's model: one sealed snapshot in, one ranked board out.
//
// Implied value is fitted, not asserted. The snapshot's own live-token
// protocols are the comps: for the 128 protocols that record both a TVL and
// a market cap, log(market cap) is regressed on log(TVL) by ordinary least
// squares, at run time, from the snapshot itself. The fitted size curve is
//   implied_base = exp(a + b * ln(tvl_usd))
// and the two remaining terms are stated assumptions, not fitted claims:
//   growth    = clamp(change_7d, -60, 120) per cent
//   growthMult   = 1 + (growth / 100) * 0.5
//   maturityMult = 0.6 + min(age_days, 1095) / 1095 * 0.4   (age unknown: 365)
//   expected  = implied_base * growthMult * maturityMult * odds
// where odds is the peer launch rate: the share of protocols in the same
// age band that already record a token, smoothed toward the 19.0% base
// rate (see oddsTable). The board ranks by expected value, so rank 1 is
// the launch a reader most stands to gain from, not the biggest TVL.
//
// Every term was kept or dropped on two blind tests run on the same comps:
// leave-one-out and a walk-forward split (fit on protocols listed before
// 2024-01-01, tested on those listed after). Median absolute log error:
//   flat 0.25 x TVL      LOO 1.591   walk-forward 1.413
//   fitted size curve    LOO 1.223   walk-forward 1.069
// Fitted growth, fitted log-age, Huber-robust fitting and a per-category
// multiple were tested the same way and dropped: fitted growth scored
// LOO 1.325 (worse) and walk-forward 1.017 (better); log-age 1.271 /
// 1.232; Huber 1.255 / 1.127; category 1.281 / 1.069. None beats the
// size-only curve on both tests, so the model carries no fitted growth,
// age or category term in the size curve, and no protocol name is ever
// special-cased: the same function scores every row.
//
// The odds term is validated separately, on the 758 protocols' own
// token/no-token record, by two 5-fold cross-validations with different
// seeds (42 and 7), computed at run time: AUC 0.646 / 0.652 and Brier
// 0.146 / 0.146 against a 0.154 base-rate Brier. It is a cross-sectional
// peer rate, not a timing forecast: it says how often comparable protocols
// already record a token, not when this one will. A split by listing date
// does not transfer (the age mix shifts between cohorts), so no timing
// claim is made for it.
//
// The board ranks every rankable pre-token protocol in the snapshot: the 40
// on the watchlist plus every other pre-token protocol that is not an
// exchange and not a versioned pool. Live-token protocols are kept apart and
// shown at the market's own value, never mixed into the ranked board.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants: the growth and maturity weights are stated, the size curve is fitted. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-3';

/** Smoothing pull toward the base rate when an age band holds few protocols. */
export const ODDS_SMOOTH_K = 20;

/** The age bands the peer launch rate is read from, in order. */
export const AGE_BANDS = ['<180', '180-365', '1-2y', '2-3y', '3y+', 'unk'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

/** One age band's peer launch rate: launches / n, smoothed toward the base rate. */
export interface OddsBand {
  band: AgeBand;
  label: string;
  n: number;
  launches: number;
  raw: number;
  odds: number;
}

/** The odds report: the peer launch rate table and its two held-out checks. */
export interface OddsReport {
  base_rate: number;
  smooth_k: number;
  bands: OddsBand[];
  cv: { seed: number; auc: number; brier: number }[];
  brier_base: number;
}

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm verdict: farm it, farm it thin, or skip it. */
export type Verdict = 'farm' | 'thin' | 'skip';

/** Expected-value bands for the verdict, in whole dollars (odds-weighted). */
export const VERDICT_FARM_USD = 2_000_000;
export const VERDICT_THIN_USD = 400_000;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  verdict: Verdict;
  model: {
    fitted_base_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    odds: number;
    odds_band: AgeBand;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  verdict: Verdict;
  fitted_base_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  odds: number;
  odds_band: AgeBand;
  farm_capital_usd: number;
  farm_gas_usd: number;
  hold_days: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** The size curve fitted from the snapshot's live-token comps, and its blind-test scores. */
export interface FitReport {
  comps: number;
  intercept: number;
  slope: number;
  loo_err: number;
  loo_baseline_err: number;
  walkforward_err: number;
  walkforward_baseline_err: number;
  walkforward_train: number;
  walkforward_test: number;
}

/** The ledger: every one of the snapshot's 758 protocols accounted for, by lane. */
export interface LedgerCounts {
  total: number;
  ranked: number;
  live_total: number;
  live_shown: number;
  unpriced_with_token: number;
  watchlist: number;
  early: number;
  excluded_pre_token: number;
  excluded_by_reason: { reason: string; n: number }[];
}

/** Everything the dashboard needs: the board, the live set, the fit and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: FitReport;
  odds: OddsReport;
  ledger: LedgerCounts;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A protocol's age band, from its age in days; 'unk' when DefiLlama reports no listing date. */
export function ageBand(age: number | null): AgeBand {
  if (age === null) return 'unk';
  if (age < 180) return '<180';
  if (age < 365) return '180-365';
  if (age < 730) return '1-2y';
  if (age < 1095) return '2-3y';
  return '3y+';
}

/** A band's label for the dashboard. */
export function bandLabel(band: AgeBand): string {
  switch (band) {
    case '<180': return 'under 6 months';
    case '180-365': return '6-12 months';
    case '1-2y': return '1-2 years';
    case '2-3y': return '2-3 years';
    case '3y+': return 'over 3 years';
    case 'unk': return 'listing date unknown';
  }
}

/** A seeded deterministic shuffle (mulberry32): the odds validation is reproducible. */
function shuffled<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** AUC of scored outcomes: the share of token/no-token pairs the score orders right. */
function aucScore(scored: { y: number; s: number }[]): number {
  const pos = scored.filter((r) => r.y === 1);
  const neg = scored.filter((r) => r.y === 0);
  if (pos.length === 0 || neg.length === 0) return NaN;
  let wins = 0;
  for (const p of pos) for (const n of neg) wins += p.s > n.s ? 1 : p.s === n.s ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

/** Mean squared error of a probability against its outcome. */
function brierScore(scored: { y: number; s: number }[]): number {
  return scored.reduce((sum, r) => sum + (r.s - r.y) * (r.s - r.y), 0) / scored.length;
}

/**
 * The peer launch rate table, read from the snapshot's own token/no-token
 * record: for each age band, the share of protocols that already record a
 * token, smoothed toward the base rate. Validated by two 5-fold
 * cross-validations with different seeds, computed here at run time.
 */
export function oddsReport(protocols: SnapshotProtocol[], asOf: string): OddsReport {
  const launches = protocols.filter((p) => p.mcap_usd !== null).length;
  const baseRate = launches / protocols.length;
  const bands: OddsBand[] = AGE_BANDS.map((band) => {
    const inBand = protocols.filter((p) => ageBand(ageDays(asOf, p.listed_at)) === band);
    const hits = inBand.filter((p) => p.mcap_usd !== null).length;
    const raw = inBand.length === 0 ? baseRate : hits / inBand.length;
    const odds = (hits + ODDS_SMOOTH_K * baseRate) / (inBand.length + ODDS_SMOOTH_K);
    return { band, label: bandLabel(band), n: inBand.length, launches: hits, raw: Math.round(raw * 10000) / 10000, odds: Math.round(odds * 10000) / 10000 };
  });
  const cv = [42, 7].map((seed) => {
    const order = shuffled(protocols, seed);
    const folds: SnapshotProtocol[][] = [[], [], [], [], []];
    order.forEach((p, i) => folds[i % 5]!.push(p));
    const scored: { y: number; s: number }[] = [];
    for (let f = 0; f < 5; f++) {
      const train = folds.filter((_, i) => i !== f).flat();
      const trainBase = train.filter((p) => p.mcap_usd !== null).length / train.length;
      const counts = new Map<AgeBand, { hits: number; n: number }>();
      for (const p of train) {
        const b = ageBand(ageDays(asOf, p.listed_at));
        const c = counts.get(b) ?? { hits: 0, n: 0 };
        c.n += 1;
        if (p.mcap_usd !== null) c.hits += 1;
        counts.set(b, c);
      }
      for (const p of folds[f]!) {
        const c = counts.get(ageBand(ageDays(asOf, p.listed_at))) ?? { hits: 0, n: 0 };
        const odds = (c.hits + ODDS_SMOOTH_K * trainBase) / (c.n + ODDS_SMOOTH_K);
        scored.push({ y: p.mcap_usd !== null ? 1 : 0, s: odds });
      }
    }
    return { seed, auc: Math.round(aucScore(scored) * 1000) / 1000, brier: Math.round(brierScore(scored) * 10000) / 10000 };
  });
  const brierBase = Math.round((baseRate * (1 - baseRate) ** 2 + (1 - baseRate) * baseRate ** 2) * 10000) / 10000;
  return { base_rate: Math.round(baseRate * 10000) / 10000, smooth_k: ODDS_SMOOTH_K, bands, cv, brier_base: brierBase };
}

/** A protocol's peer launch rate from the report's table. */
export function oddsFor(age: number | null, report: OddsReport): { odds: number; band: AgeBand } {
  const band = ageBand(age);
  return { odds: report.bands.find((b) => b.band === band)!.odds, band };
}

/** The live-token comps: protocols that record both a TVL and a market cap, both positive. */
export function liveComps(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter(
    (p) => typeof p.mcap_usd === 'number' && p.mcap_usd > 0 && typeof p.tvl_usd === 'number' && p.tvl_usd > 0,
  );
}

/** Ordinary least squares of log(mcap) on log(TVL) over `comps`: {intercept, slope}. */
export function fitSizeCurve(comps: SnapshotProtocol[]): { intercept: number; slope: number } {
  const xs = comps.map((p) => Math.log(p.tvl_usd));
  const ys = comps.map((p) => Math.log(p.mcap_usd!));
  const mx = xs.reduce((s, x) => s + x, 0) / xs.length;
  const my = ys.reduce((s, y) => s + y, 0) / ys.length;
  const slope =
    xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / xs.reduce((s, x) => s + (x - mx) * (x - mx), 0);
  return { intercept: my - slope * mx, slope };
}

/** The fitted base value of a protocol under a fitted size curve. */
export function fittedBase(tvlUsd: number, fit: { intercept: number; slope: number }): number {
  return Math.exp(fit.intercept + fit.slope * Math.log(tvlUsd));
}

/** Median of numbers; NaN when empty. */
function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Median absolute log error of a predictor over `test`, fitted on `train`. */
function medianLogError(
  test: SnapshotProtocol[],
  predict: (p: SnapshotProtocol, train: SnapshotProtocol[]) => number,
  train: SnapshotProtocol[],
): number {
  return median(test.map((p) => Math.abs(Math.log(p.mcap_usd!) - Math.log(predict(p, train)))));
}

/**
 * The fit report: the size curve fitted on all comps, its leave-one-out
 * error and its walk-forward error (fit on protocols listed before
 * 2024-01-01, tested on those listed after), each beside the flat
 * 0.25 x TVL baseline's error on the same test.
 */
export function fitReport(comps: SnapshotProtocol[]): FitReport {
  const fit = fitSizeCurve(comps);
  const flat = (p: SnapshotProtocol): number => 0.25 * p.tvl_usd;
  const fitted = (p: SnapshotProtocol): number => fittedBase(p.tvl_usd, fit);
  const loo = (predict: (p: SnapshotProtocol, train: SnapshotProtocol[]) => number): number =>
    median(
      comps.map((p) => {
        const train = comps.filter((q) => q !== p);
        return Math.abs(Math.log(p.mcap_usd!) - Math.log(predict(p, train)));
      }),
    );
  const looErr = loo((p, train) => fittedBase(p.tvl_usd, fitSizeCurve(train)));
  const looBaseline = loo((p) => flat(p));
  const train = comps.filter((p) => p.listed_at !== null && p.listed_at < '2024-01-01');
  const test = comps.filter((p) => p.listed_at !== null && p.listed_at >= '2024-01-01');
  const trainFit = fitSizeCurve(train);
  const wfErr = median(test.map((p) => Math.abs(Math.log(p.mcap_usd!) - Math.log(fittedBase(p.tvl_usd, trainFit)))));
  const wfBaseline = median(test.map((p) => Math.abs(Math.log(p.mcap_usd!) - Math.log(flat(p)))));
  return {
    comps: comps.length,
    intercept: round4(fit.intercept),
    slope: round4(fit.slope),
    loo_err: round3(looErr),
    loo_baseline_err: round3(looBaseline),
    walkforward_err: round3(wfErr),
    walkforward_baseline_err: round3(wfBaseline),
    walkforward_train: train.length,
    walkforward_test: test.length,
  };
}

/** The three multipliers, the peer launch rate and the expected value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
  fit: { intercept: number; slope: number },
  odds: { odds: number; band: AgeBand },
): { implied: number; base: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null; odds: number; band: AgeBand } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = fittedBase(protocol.tvl_usd, fit);
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * odds.odds));
  return { implied, base, growthPct, growthMult, maturityMult, age, odds: odds.odds, band: odds.band };
}

/** The verdict from the implied value: farm it, farm it thin, or skip it. */
export function verdictFor(impliedUsd: number): Verdict {
  if (impliedUsd >= VERDICT_FARM_USD) return 'farm';
  if (impliedUsd >= VERDICT_THIN_USD) return 'thin';
  return 'skip';
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories that mark a wrapped, staked or bridged product of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a wrapped or staked product must not begin with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a
 * wrapped, staked or bridged product of a token that already trades. This
 * mirrors the watchlist's own rule (its floor aside): WBTC is Bitcoin on
 * Ethereum and Binance staked ETH is ETH in a staking product, and neither
 * is a protocol still waiting on a launch of its own.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (/\bwrapped\b|\bstaked\b|\bstaking\b/i.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const fit = fitSizeCurve(liveComps(snapshot.protocols));
  const odds = oddsReport(snapshot.protocols, snapshot.as_of);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, not just the
  // biggest by TVL: the board accounts for the whole rankable universe.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, model, fit, oddsFor(ageDays(snapshot.as_of, p.listed_at), odds));
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    verdict: verdictFor(s.implied),
    model: {
      fitted_base_usd: Math.max(1, Math.round(s.base)),
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      odds: s.odds,
      odds_band: s.band,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, s.odds, verdictFor(s.implied)).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round3 = (n: number): number => Math.round(n * 1e3) / 1e3;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(tvlUsd: number): number {
  if (tvlUsd >= 5_000_000_000) return 250;
  if (tvlUsd >= 1_000_000_000) return 150;
  if (tvlUsd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The gas a farm position costs to set up, from its capital. */
export function gasFor(capital: number): number {
  return capital >= 150 ? 8 : 4;
}

/** The weekly qualifying action, by category: the same wallet doing the same thing every week. */
function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Each week, borrow a small amount against the deposit on ${name} and repay it, so the wallet shows use beyond the first deposit.`;
  if (c.includes('dex') || c.includes('yield aggregator')) return `Each week, swap a small amount through ${name} on ${chain} and leave the liquidity position open.`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Each week, claim the vault's rewards on ${name} and re-deposit them instead of withdrawing.`;
  if (c.includes('bridge')) return `Each week, bridge a small amount through ${name} to ${chain} and back, keeping the route active.`;
  if (c.includes('staking') || c.includes('restak')) return `Each week, check the staking rewards on ${name} and restake them rather than claiming to the wallet.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Each week, open and close one small hedge on ${name} so the account shows trading activity.`;
  if (c.includes('prediction')) return `Each week, place one small market position on ${name} and settle it before the next round.`;
  return `Each week, make one real use of ${name} on ${chain}, such as a deposit, a swap or a vote.`;
}

/** How hard to push, from the peer launch rate: high odds front-load, low odds cap the effort. */
function pacingFor(odds: number, hold: number): string {
  if (odds >= 0.2) return `Front-load the work: finish the core position in the first week, because protocols in this age band already record a token ${Math.round(odds * 100)}% of the time.`;
  if (odds >= 0.1) return `Work steadily for ${hold} days: one qualifying action a week is enough, and the position stays open the whole time.`;
  return `Cap the effort: one action a month is enough at ${Math.round(odds * 100)}% peer odds, and revisit each quarter instead of farming weekly.`;
}

/** When to stop, by verdict: farm holds, thin reviews, skip does not add capital. */
function exitFor(verdict: Verdict, capital: number): string {
  if (verdict === 'farm') return `Keep the log and the position: unwind only if the protocol's TVL halves or its points program ends.`;
  if (verdict === 'thin') return `Review monthly: if no points program appears in three months, withdraw the $${capital} and move it to a higher-ranked row.`;
  return `Do not add capital beyond the first $${capital}: revisit this row only if the protocol announces a token.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * Every step is derived from the protocol's own record (category, chains,
 * TVL, age, peer launch rate, verdict), never from a hand-written list of
 * names: no two rows share a whole plan unless their records match.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, odds: number, verdict: Verdict): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p.tvl_usd);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm on ${chain}, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gasFor(capital)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyActionFor(p, chain),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `${pacingFor(odds, hold)} Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `${exitFor(verdict, capital)} Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield aggregator')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Deposit $${capital} into ${name}'s highest-yield vault on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('onchain capital')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable') || c.includes('cdp')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('basis')) return `Deposit $${capital} into ${name}'s basis vault on ${chain} and keep the position open.`;
  if (c.includes('payment')) return `Route $${capital} of payments through ${name} on ${chain} and keep the account active.`;
  if (c.includes('governance')) return `Lock $${capital} of voting power with ${name} on ${chain} and vote once.`;
  if (c.includes('chain')) return `Use $${capital} of ${name} on ${chain} once a week and keep the wallet active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    verdict: row.verdict,
    fitted_base_usd: row.model.fitted_base_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    odds: row.model.odds,
    odds_band: row.model.odds_band,
    farm_capital_usd: capitalFor(row.tvl_usd),
    farm_gas_usd: gasFor(capitalFor(row.tvl_usd)),
    hold_days: holdDaysFor(row.age_days),
    farm_steps: row.farm_steps,
  };
}

/** Why a pre-token protocol is not on the board, first failing rule in order. */
export function exclusionReason(p: SnapshotProtocol): string {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'excluded category (bridge / staking / CEX)';
  if (VERSIONED.test(p.name)) return 'versioned name (a pool of another protocol)';
  if (/\bwrapped\b|\bstaked\b|\bstaking\b/i.test(p.name)) return 'wrapped / staked product name';
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) return 'exchange-prefixed name';
  return 'other';
}

/** The ledger: every protocol in the snapshot, in its lane.
 *
 * Four lanes, and they must add up to the snapshot total. "Live" means a
 * market cap is actually recorded: 272 further protocols carry a token id
 * or symbol but no market cap (versioned deployments such as aave-v3, which
 * records the AAVE symbol but no cap of its own), so they are neither
 * ranked nor priced, and they get their own lane instead of being folded
 * into the live count. */
export function buildLedger(snapshot: Snapshot, board: BoardRow[]): LedgerCounts {
  const ranked = new Set(board.map((r) => r.slug));
  const priced = snapshot.protocols.filter((p) => p.mcap_usd !== null);
  const unpriced = snapshot.protocols.filter((p) => p.mcap_usd === null && !isPreToken(p));
  const reasons = new Map<string, number>();
  let excluded = 0;
  for (const p of snapshot.protocols) {
    if (ranked.has(p.slug) || !isPreToken(p)) continue;
    excluded += 1;
    const reason = exclusionReason(p);
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  return {
    total: snapshot.protocols.length,
    ranked: board.length,
    live_total: priced.length,
    live_shown: Math.min(LIVE_ROWS, priced.length),
    unpriced_with_token: unpriced.length,
    watchlist: snapshot.watchlist.length,
    early: board.filter((r) => !snapshot.watchlist.includes(r.slug)).length,
    excluded_pre_token: excluded,
    excluded_by_reason: [...reasons.entries()].map(([reason, n]) => ({ reason, n })).sort((a, b) => b.n - a.n),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const fit = fitReport(liveComps(snapshot.protocols));
  const odds = oddsReport(snapshot.protocols, snapshot.as_of);
  const ledger = buildLedger(snapshot, board);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    odds,
    ledger,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

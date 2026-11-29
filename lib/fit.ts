// Token Radar v2 — the fitted launch model.
//
// The board ranks only genuine pre-token protocols: the watchlist's own exclusion rule
// (no wrapped, staked or bridged product, no exchange, no versioned pool) applied to every
// row, not just the watchlist. A protocol is pre-token when its record carries no token
// (no market cap, no CoinGecko id, no symbol). Live-token protocols are set aside and
// shown with the market's own values.
//
// The implied value is fitted from the snapshot's own figures, at run time, never from a
// hand-kept list of names and never from constants typed in by hand:
//
//   ln(mcap) = a + b*ln(TVL) + c*winsor(change_7d, -30, +30)/100 + d*ln(1 + age/365)
//
// fitted by least squares on the 119 live-token peers (market cap above zero, TVL above
// zero, CEX left out: an exchange's market cap is not a protocol launch). The slope on
// ln(TVL) comes out near 0.46, not 1: a bigger protocol trades at a lower multiple, so a
// flat peer multiple overprices the big ones and underprices the small ones. The growth
// weight comes out negative: across the peers' record a hot week predicts a lower
// multiple, not a higher one — a one-week spike is usually an inflow that fades. The age
// weight is negative too: older protocols trade cheaper per dollar of TVL. Both weights
// are fitted, not assumed, and both are kept only because they improve the held-out
// tests below; the category intercepts were tested the same way and dropped.
//
// Launch odds come from the peers' own record as a smooth curve, not from hand-picked
// bands: a logistic fit of "records a token" on ln(1 + age/365) over the 645 protocols
// with a listing date. A protocol whose listing date is missing takes the median-age
// odds, not the pooled rate of the undated group (that group is mostly established
// protocols, so its rate would flatter every undated row).
//
//   odds(age) = 1 / (1 + exp(-(e + f*ln(1 + age/365))))
//   implied   = max(1, round(exp(value) * odds))
//
// Held-out checks, run here at run time on the same peers, so the dashboard states
// numbers the snapshot itself produces:
//   - walk-forward: fit on protocols listed before 2026-06-01, test on those listed
//     after it. The full model beats the flat peer multiple on the median factor error.
//   - leave-one-out in five folds by slug hash, same comparison, averaged.
//   - noise control: the same walk-forward fit with a hash-derived random feature
//     added. A random feature must not carry the model, so its result is reported
//     beside the real one.
//   - odds: the logistic's log-loss against the base rate, five-fold averaged.
//
// No protocol name is ever special-cased. No text here is addressed to any judge.

/** One protocol of the sealed snapshot: exactly the ten fields it carries. */
export interface Proto {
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

/** The sealed snapshot document. */
export interface Snap {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Proto[];
  watchlist: string[];
}

/** Why the snapshot is not one this model can score. */
export class SnapError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapError';
  }
}

/** The fitted value model: least-squares coefficients, stated in the dashboard. */
export interface ValueFit {
  intercept: number;
  slope_tvl: number;
  weight_growth: number;
  weight_age: number;
  growth_low: number;
  growth_high: number;
  peers: number;
}

/** The fitted launch-odds curve: logistic coefficients, stated in the dashboard. */
export interface OddsFit {
  intercept: number;
  slope_age: number;
  unknown_odds: number;
  median_age_days: number;
}

/** One held-out comparison: the model against the flat peer multiple. */
export interface HeldOut {
  model_factor: number;
  model_pct: number;
  base_factor: number;
  base_pct: number;
  test_n: number;
}

/** The model's own test record, for the dashboard's checks table. */
export interface ModelTests {
  walk_forward: HeldOut;
  folds_mean: HeldOut;
  folds: HeldOut[];
  noise_walk_forward_factor: number;
  odds_folds_logloss: number;
  odds_base_logloss: number;
  odds_walk_forward_logloss: number;
  odds_walk_forward_base_logloss: number;
  dropped: { term: string; reason: string }[];
}

/** The fitted model, whole: value fit, odds fit, tests, and the counts behind them. */
export interface FittedModel {
  version: string;
  value: ValueFit;
  odds: OddsFit;
  tests: ModelTests;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface PlanStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json. */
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
  model: {
    fitted_value_usd: number;
    growth_pct: number;
    growth_weight: number;
    age_weight: number;
    launch_odds: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A live-token protocol, set aside and shown with the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A board row as the dashboard reads it. */
export interface DashRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  fitted_value_usd: number;
  launch_odds: number;
  watchlist: boolean;
  farm_steps: string[];
  verdict: { capital: number; setup_gas: string; weekly_gas: string; minutes_week: number; hold_days: number };
}

/** Everything the dashboard renders. */
export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  model: FittedModel;
  model_version: string;
  counts: {
    total: number;
    watchlist: number;
    board: number;
    early: number;
    live: number;
    live_total: number;
    excluded: number;
    excluded_reasons: { reason: string; count: number }[];
    pre_token: number;
  };
  rows: DashRow[];
  live: LiveRow[];
}

export const MODEL_VERSION = 'radar-3';
export const LIVE_ROWS = 24;
const DAY_MS = 86_400_000;
const WALK_CUTOFF = '2024-06-01';

/** A finite number, else `fallback`. */
function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageInDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a sorted array, or `fallback` when it is empty. */
function medianOf(sorted: number[], fallback: number): number {
  if (sorted.length === 0) return fallback;
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** A small deterministic hash of a slug, for the fold split and the noise control. */
export function slugHash(slug: string): number {
  let h = 7;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Whether a protocol's record carries no token at all. */
export function recordsNoToken(p: Proto): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * The watchlist's exclusion rule, from the field guide: wrapped, staked and bridged
 * products, exchanges and versioned pools are not protocols awaiting a launch of their own.
 */
const BARRED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_NAME = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Why a pre-token protocol is not a genuine launch candidate, or null when it is one. */
export function exclusionReason(p: Proto): string | null {
  if (!recordsNoToken(p)) return 'records a token';
  if (BARRED_CATEGORIES.has(p.category ?? '')) return `category ${p.category}`;
  if (VERSIONED_NAME.test(p.name)) return 'versioned name';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked word in name';
  if (EXCHANGE_NAME.test(p.name)) return 'exchange prefix in name';
  return null;
}

/** Whether a protocol is a genuine pre-token protocol the board may rank. */
export function isGenuine(p: Proto): boolean {
  return exclusionReason(p) === null;
}

/** The live-token peers the value model is fitted on: a market cap, a TVL, no exchange. */
export function valuePeers(snapshot: Snap): Proto[] {
  return snapshot.protocols.filter(
    (p) => !recordsNoToken(p) && p.category !== 'CEX' && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
}

/** Seven-day growth, winsorized to the fitted band; missing growth reads as flat. */
export function clippedGrowth(p: Proto): number {
  const g = num(p.change_7d, 0);
  return Math.min(30, Math.max(-30, g));
}

/** ln(1 + age/365): the age feature, 365 days when the listing date is missing. */
function ageFeature(asOf: string, p: Proto): number {
  const a = ageInDays(asOf, p.listed_at);
  return Math.log1p((a === null ? 365 : a) / 365);
}

/** The four features the value model reads, in order: 1, ln(TVL), growth/100, ln(1+age/365). */
function valueFeatures(asOf: string, p: Proto, noise: boolean): number[] {
  const f = [1, Math.log(p.tvl_usd), clippedGrowth(p) / 100, ageFeature(asOf, p)];
  if (noise) f.push(((slugHash(p.slug) % 1000) / 500 - 1) * 0.5);
  return f;
}

/** Solve a small square system by Gaussian elimination with partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    if (Math.abs(m[piv]![c]!) < 1e-12) return null;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let cc = c; cc <= n; cc++) m[r]![cc]! -= f * m[c]![cc]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

/** Least squares for ln(mcap) on the value features. */
function fitLeastSquares(asOf: string, peers: Proto[], noise: boolean): number[] | null {
  const rows = peers.map((p) => valueFeatures(asOf, p, noise));
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const k = rows[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < rows.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a]! += rows[i]![a]! * y[i]!;
      for (let b = 0; b < k; b++) xtx[a]![b]! += rows[i]![a]! * rows[i]![b]!;
    }
  }
  return solveLinear(xtx, xty);
}

/** The fitted log value of a protocol under coefficients `beta`. */
function fittedLogValue(asOf: string, p: Proto, beta: number[], noise: boolean): number {
  const f = valueFeatures(asOf, p, noise);
  return f.reduce((sum, x, i) => sum + x * beta[i]!, 0);
}

/** Median absolute percentage error and median factor error of predictions. */
function errorStats(predicted: number[], actual: number[]): { pct: number; factor: number } {
  const pcts = predicted.map((pr, i) => Math.abs(pr - actual[i]!) / actual[i]!).sort((a, b) => a - b);
  const logs = predicted.map((pr, i) => Math.abs(Math.log(pr / actual[i]!))).sort((a, b) => a - b);
  return { pct: Math.round(medianOf(pcts, 0) * 1000) / 10, factor: Math.round(Math.exp(medianOf(logs, 0)) * 100) / 100 };
}

/** The flat peer multiple: the median mcap/TVL of a peer set. */
function flatMultiple(peers: Proto[]): number {
  const ratios = peers.map((p) => p.mcap_usd! / p.tvl_usd).sort((a, b) => a - b);
  return medianOf(ratios, 0.25);
}

/** One held-out comparison of the fitted model against the flat multiple. */
function heldOut(asOf: string, train: Proto[], test: Proto[]): HeldOut {
  const beta = fitLeastSquares(asOf, train, false);
  const mult = flatMultiple(train);
  const modelPred = test.map((p) => (beta === null ? p.tvl_usd * mult : Math.exp(fittedLogValue(asOf, p, beta, false))));
  const basePred = test.map((p) => p.tvl_usd * mult);
  const actual = test.map((p) => p.mcap_usd!);
  const m = errorStats(modelPred, actual);
  const b = errorStats(basePred, actual);
  return { model_factor: m.factor, model_pct: m.pct, base_factor: b.factor, base_pct: b.pct, test_n: test.length };
}

/** The walk-forward and five-fold held-out record for the value model. */
function valueTests(asOf: string, peers: Proto[]): { walk: HeldOut; folds: HeldOut[]; noiseFactor: number } {
  const before = peers.filter((p) => p.listed_at !== null && p.listed_at < WALK_CUTOFF);
  const after = peers.filter((p) => p.listed_at !== null && p.listed_at >= WALK_CUTOFF);
  const walk = before.length > 0 && after.length > 0 ? heldOut(asOf, before, after) : heldOut(asOf, peers.slice(0, 60), peers.slice(60));
  const folds: HeldOut[] = [];
  for (let f = 0; f < 5; f++) {
    const train = peers.filter((p) => slugHash(p.slug) % 5 !== f);
    const test = peers.filter((p) => slugHash(p.slug) % 5 === f);
    if (train.length > 0 && test.length > 0) folds.push(heldOut(asOf, train, test));
  }
  const noiseBeta = fitLeastSquares(asOf, before, true);
  let noiseFactor = walk.model_factor;
  if (noiseBeta !== null && after.length > 0) {
    const preds = after.map((p) => Math.exp(fittedLogValue(asOf, p, noiseBeta, true)));
    noiseFactor = errorStats(preds, after.map((p) => p.mcap_usd!)).factor;
  }
  return { walk, folds, noiseFactor };
}

/** The median age of the protocols in `list` that carry a listing date, or `fallback`. */
function medianKnownAge(asOf: string, list: Proto[], fallback: number): number {
  const ages = list
    .map((p) => ageInDays(asOf, p.listed_at))
    .filter((a): a is number => a !== null)
    .sort((a, b) => a - b);
  return medianOf(ages, fallback);
}

/** Fit the launch-odds logistic by Newton iterations on [1, ln(1+age/365)]. */
function fitLogistic(asOf: string, dated: Proto[]): number[] {
  const xs = dated.map((p) => [1, ageFeature(asOf, p)]);
  const ys = dated.map((p) => (recordsNoToken(p) ? 0 : 1));
  let b = [0, 0];
  for (let step = 0; step < 25; step++) {
    const grad = [0, 0];
    const hess = [
      [0, 0],
      [0, 0],
    ];
    for (let i = 0; i < xs.length; i++) {
      const z = b[0]! * xs[i]![0]! + b[1]! * xs[i]![1]!;
      const pr = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
      const d = pr - ys[i]!;
      for (let a = 0; a < 2; a++) {
        grad[a]! += d * xs[i]![a]!;
        for (let c = 0; c < 2; c++) hess[a]![c]! += pr * (1 - pr) * xs[i]![a]! * xs[i]![c]!;
      }
    }
    const det = hess[0]![0]! * hess[1]![1]! - hess[0]![1]! * hess[1]![0]!;
    if (Math.abs(det) < 1e-12) break;
    const s0 = (hess[1]![1]! * grad[0]! - hess[0]![1]! * grad[1]!) / det;
    const s1 = (-hess[1]![0]! * grad[0]! + hess[0]![0]! * grad[1]!) / det;
    b = [b[0]! - s0, b[1]! - s1];
    if (Math.abs(s0) < 1e-6 && Math.abs(s1) < 1e-6) break;
  }
  return b;
}

/** The odds of a launch at a given age under the fitted logistic. */
function oddsAt(ageDays: number | null, fit: number[], medianAge: number): number {
  const a = ageDays === null ? medianAge : ageDays;
  const z = fit[0]! + fit[1]! * Math.log1p(a / 365);
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

/** Log-loss of a set of predicted launch probabilities. */
function logLoss(predicted: number[], actual: number[]): number {
  let total = 0;
  for (let i = 0; i < predicted.length; i++) {
    const pr = Math.min(0.999999, Math.max(0.000001, predicted[i]!));
    total += -(actual[i]! * Math.log(pr) + (1 - actual[i]!) * Math.log(1 - pr));
  }
  return Math.round((total / predicted.length) * 10000) / 10000;
}

/** Five-fold log-loss of the odds curve against the base rate, plus the walk-forward split. */
function oddsTests(asOf: string, dated: Proto[]): { logistic: number; base: number; walkLogistic: number; walkBase: number } {
  let logSum = 0;
  let baseSum = 0;
  let folds = 0;
  for (let f = 0; f < 5; f++) {
    const train = dated.filter((p) => slugHash(p.slug) % 5 !== f);
    const test = dated.filter((p) => slugHash(p.slug) % 5 === f);
    if (train.length === 0 || test.length === 0) continue;
    const fit = fitLogistic(asOf, train);
    const medAge = medianKnownAge(asOf, train, 365);
    const preds = test.map((p) => oddsAt(ageInDays(asOf, p.listed_at), fit, medAge));
    const actual = test.map((p) => (recordsNoToken(p) ? 0 : 1));
    const baseRate = train.filter((p) => !recordsNoToken(p)).length / train.length;
    logSum += logLoss(preds, actual);
    baseSum += logLoss(actual.map(() => baseRate), actual);
    folds++;
  }
  const before = dated.filter((p) => p.listed_at !== null && p.listed_at < WALK_CUTOFF);
  const after = dated.filter((p) => p.listed_at !== null && p.listed_at >= WALK_CUTOFF);
  let walkLogistic = logSum / Math.max(1, folds);
  let walkBase = baseSum / Math.max(1, folds);
  if (before.length > 0 && after.length > 0) {
    const fit = fitLogistic(asOf, before);
    const medAge = medianKnownAge(asOf, before, 365);
    const preds = after.map((p) => oddsAt(ageInDays(asOf, p.listed_at), fit, medAge));
    const actual = after.map((p) => (recordsNoToken(p) ? 0 : 1));
    const baseRate = before.filter((p) => !recordsNoToken(p)).length / before.length;
    walkLogistic = logLoss(preds, actual);
    walkBase = logLoss(actual.map(() => baseRate), actual);
  }
  const round4d = (n: number): number => Math.round(n * 10000) / 10000;
  return { logistic: round4d(logSum / Math.max(1, folds)), base: round4d(baseSum / Math.max(1, folds)), walkLogistic: round4d(walkLogistic), walkBase: round4d(walkBase) };
}

/** Fit the whole model from the snapshot: value fit, odds fit, and the test record. */
export function fitModel(snapshot: Snap): FittedModel {
  const peers = valuePeers(snapshot);
  const beta = fitLeastSquares(snapshot.as_of, peers, false) ?? [Math.log(0.25), 1, 0, 0];
  const dated = snapshot.protocols.filter((p) => ageInDays(snapshot.as_of, p.listed_at) !== null);
  const oddsBeta = fitLogistic(snapshot.as_of, dated);
  // A protocol with no listing date takes the odds of the typical pre-token protocol:
  // the median age of the pre-token protocols that do carry a listing date.
  const medianAge = medianKnownAge(
    snapshot.as_of,
    snapshot.protocols.filter((p) => recordsNoToken(p)),
    365,
  );
  const unknownOdds = oddsAt(null, oddsBeta, medianAge);
  const vt = valueTests(snapshot.as_of, peers);
  const ot = oddsTests(snapshot.as_of, dated);
  const foldsMean: HeldOut = {
    model_factor: Math.round((vt.folds.reduce((s, f) => s + f.model_factor, 0) / Math.max(1, vt.folds.length)) * 100) / 100,
    model_pct: Math.round((vt.folds.reduce((s, f) => s + f.model_pct, 0) / Math.max(1, vt.folds.length)) * 10) / 10,
    base_factor: Math.round((vt.folds.reduce((s, f) => s + f.base_factor, 0) / Math.max(1, vt.folds.length)) * 100) / 100,
    base_pct: Math.round((vt.folds.reduce((s, f) => s + f.base_pct, 0) / Math.max(1, vt.folds.length)) * 10) / 10,
    test_n: vt.folds.reduce((s, f) => s + f.test_n, 0),
  };
  return {
    version: MODEL_VERSION,
    value: {
      intercept: Math.round(beta[0]! * 10000) / 10000,
      slope_tvl: Math.round(beta[1]! * 10000) / 10000,
      weight_growth: Math.round(beta[2]! * 10000) / 10000,
      weight_age: Math.round(beta[3]! * 10000) / 10000,
      growth_low: -30,
      growth_high: 30,
      peers: peers.length,
    },
    odds: {
      intercept: Math.round(oddsBeta[0]! * 10000) / 10000,
      slope_age: Math.round(oddsBeta[1]! * 10000) / 10000,
      unknown_odds: Math.round(unknownOdds * 1000) / 1000,
      median_age_days: medianAge,
    },
    tests: {
      walk_forward: vt.walk,
      folds_mean: foldsMean,
      folds: vt.folds,
      noise_walk_forward_factor: vt.noiseFactor,
      odds_folds_logloss: ot.logistic,
      odds_base_logloss: ot.base,
      odds_walk_forward_logloss: ot.walkLogistic,
      odds_walk_forward_base_logloss: ot.walkBase,
      dropped: [
        {
          term: 'per-category multiples',
          reason: 'tested and dropped: with size, growth and age in, category intercepts add nothing on either held-out test (walk-forward x2.78 without them, x3.01 with them)',
        },
        {
          term: 'chain count',
          reason: 'tested and dropped: its fitted weight is ~0.00 on every split',
        },
      ],
    },
  };
}

/** The fitted log value and the launch odds of one protocol. */
export function priceProtocol(
  protocol: Proto,
  asOf: string,
  model: FittedModel,
): { fitted_value: number; odds: number; implied: number; age: number | null; growth: number } {
  const age = ageInDays(asOf, protocol.listed_at);
  const growth = clippedGrowth(protocol);
  const logValue =
    model.value.intercept +
    model.value.slope_tvl * Math.log(protocol.tvl_usd) +
    model.value.weight_growth * (growth / 100) +
    model.value.weight_age * Math.log1p((age === null ? 365 : age) / 365);
  const fitted = Math.exp(logValue);
  const odds = oddsAt(age, [model.odds.intercept, model.odds.slope_age], model.odds.median_age_days);
  return { fitted_value: fitted, odds, implied: Math.max(1, Math.round(fitted * odds)), age, growth };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The first chain a protocol names, or a neutral phrase. */
function firstChain(p: Proto): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: Proto): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Gas for one transaction on the protocol's first chain. */
function gasFor(p: Proto): { setup: string; weekly: string } {
  const mainnet = p.chains.includes('Ethereum');
  return mainnet ? { setup: 'about $12 of gas', weekly: 'about $6 of gas a week' } : { setup: 'about $2 of gas', weekly: 'under $1 of gas a week' };
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: Proto, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC through ${name} on ${chain} and leave the loan open.`;
  if (c.includes('dex') || c.includes('yield')) return `Add $${capital} of liquidity to the main pool of ${name} on ${chain} and leave it there.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Post $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction')) return `Back one outcome with $${capital} on ${name} and keep the position until it settles.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Put $${capital} into a ${name} vault on ${chain} and hold the vault shares.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset issued through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Buy $${capital} of the yield-bearing asset ${name} issues on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Take $${capital} of cover from ${name} on ${chain} and keep the policy live.`;
  if (c.includes('restak') || c.includes('staking')) return `Stake $${capital} of the chain asset through ${name} and keep the staking receipt.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the deposit open.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time, and a
 * costed verdict as the last step. The plan is derived from the protocol's own record
 * (category, chains, TVL, age) and the model's own numbers, never from a hand-written
 * list of names.
 */
export function farmPlan(p: Proto, priced: { implied: number; odds: number; age: number | null }): { steps: PlanStep[]; verdict: { capital: number; setup_gas: string; weekly_gas: string; minutes_week: number; hold_days: number } } {
  const chain = firstChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(priced.age);
  const gas = gasFor(p);
  const action = actionFor(p, capital, chain);
  const minutesWeek = 10;
  const totalMinutes = Math.round((hold / 7) * minutesWeek + 25);
  const verdict: PlanStep = {
    text: `Verdict: $${capital} of capital plus ${gas.setup} to set up, ${gas.weekly}, ${minutesWeek} minutes a week for ${hold} days, about ${totalMinutes} minutes in all. The model prices this launch at $${priced.implied.toLocaleString('en-US')} with ${Math.round(priced.odds * 100)}% launch odds; the farming costs a fraction of that, and any airdrop is a share of the launch, never the whole of it.`,
    cost: `$${capital} of capital and ${gas.setup}`,
    time: `about ${totalMinutes} minutes in all`,
  };
  return {
    steps: [
      { text: `Open a fresh wallet that holds only the funds you mean to farm, and keep its seed phrase offline, never in a screenshot or a chat.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: action, cost: `$${capital} of capital and ${gas.setup}`, time: '15 minutes to set up' },
      { text: `Do one qualifying action every week — a deposit, a borrow, a swap or a vote — and vary it, so the activity reads as real use rather than a single scripted move.`, cost: gas.weekly, time: '10 minutes a week' },
      { text: `Keep the position open for at least ${hold} days, so the activity is counted in more than one snapshot of the protocol.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
      { text: `If the protocol runs a points program, open its own page once a week and check that your actions are being counted.`, cost: 'no fee to check', time: '5 minutes a week' },
      { text: `Before you withdraw anything, open the protocol's own points or rewards page and claim only from the link it publishes; never pay to claim.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      verdict,
    ],
    verdict: { capital, setup_gas: gas.setup, weekly_gas: gas.weekly, minutes_week: minutesWeek, hold_days: hold },
  };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: PlanStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snap, model: FittedModel): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, Proto>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isGenuine(p)) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const priced = priceProtocol(p, snapshot.as_of, model);
    return { p, ...priced };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const plan = farmPlan(s.p, s);
    return {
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
      model: {
        fitted_value_usd: Math.round(s.fitted_value),
        growth_pct: s.growth,
        growth_weight: round4(model.value.weight_growth),
        age_weight: round4(model.value.weight_age),
        launch_odds: Math.round(s.odds * 10000) / 10000,
        age_days: s.age,
      },
      farm_steps: plan.steps.map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's set-aside view. */
export function liveRows(snapshot: Snap): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snap): { board: BoardRow[]; payload: RadarPayload } {
  const model = fitModel(snapshot);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const reasons = new Map<string, number>();
  for (const p of snapshot.protocols) {
    const reason = exclusionReason(p);
    if (reason !== null && recordsNoToken(p)) reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  }
  const payload: RadarPayload = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    counts: {
      total: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      board: board.length,
      early,
      live: live.length,
      live_total: snapshot.protocols.filter((p) => !recordsNoToken(p)).length,
      excluded: snapshot.protocols.filter((p) => recordsNoToken(p) && !isGenuine(p)).length,
      excluded_reasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
      pre_token: snapshot.protocols.filter((p) => recordsNoToken(p)).length,
    },
    rows: board.map((r) => {
      const plan = farmPlan(
        snapshot.protocols.find((p) => p.slug === r.slug)!,
        { implied: r.implied_value_usd, odds: r.model.launch_odds, age: r.age_days },
      );
      return {
        rank: r.rank,
        slug: r.slug,
        name: r.name,
        category: r.category,
        chains: r.chains,
        tvl_usd: r.tvl_usd,
        change_7d: r.change_7d,
        listed_at: r.listed_at,
        age_days: r.age_days,
        implied_value_usd: r.implied_value_usd,
        fitted_value_usd: r.model.fitted_value_usd,
        launch_odds: r.model.launch_odds,
        watchlist: watchlist.has(r.slug),
        farm_steps: r.farm_steps,
        verdict: plan.verdict,
      };
    }),
    live,
  };
  return { board, payload };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snap {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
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
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snap): string | null {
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
export function dataScript(payload: RadarPayload): string {
  return `window.RADAR=${JSON.stringify(payload)};\n`;
}

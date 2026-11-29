# Token Radar v2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/alvian24kei/token-radar-v2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/alvian24kei/token-radar-v2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun competition `token-radar-01` ($1,325, ten paid places). One program
reads a sealed snapshot of 758 DefiLlama protocols and writes a ranked board of the pre-token protocols
worth farming next, with a concrete farm plan and a costed verdict for each — plus a static dashboard
that shows the board, the model behind it, and a sandbox to test what the ranking depends on.

This is a genuine revision of the v1 entry (repo `alvian24kei/token-radar`). The v1 model priced
every protocol with one flat peer multiple (0.246x) and hand-picked age bands; its held-out median
error was 86.7% and it placed 7,837th of 22,665. The v2 model below is fitted from the snapshot's
own figures at run time, and every term is kept only if it passes a held-out test.

## The model (radar-3)

Implied value is fitted from the snapshot's own figures, never from a hand-kept list of names:

```
ln(market cap) = 8.3661 + 0.4567·ln(TVL) − 1.8932·(7d growth/100) − 0.4416·ln(1 + age/365)
launch odds    = 1 / (1 + exp(−(−1.6338 + 1.6384·ln(1 + age/365))))
implied        = round(exp(fitted value) × launch odds)
```

- **Size slope 0.4567, not 1** — fitted by least squares on the 119 live-token peers (market cap
  above zero, TVL above zero, exchanges left out). A bigger protocol trades at a lower multiple, so
  a flat peer multiple overprices the big ones and underprices the small ones. The slope is 0.43–0.51
  on every split, the one large, stable term.
- **Growth weight −1.8932** — 7d change winsorized to ±30% a week, because a single week's change is
  noisy (the snapshot's largest 7d move is 4,448%). The weight is negative: a hot week predicts a
  lower multiple, a spike that fades.
- **Age weight −0.4416** — older protocols trade cheaper per dollar of TVL. Age is the time since
  the protocol was first listed. A protocol with no listing date is scored at one year for the
  value model, and takes the median-age odds of the typical pre-token protocol for the launch odds
  (516 days → 45%), not the pooled rate of the undated group, which is mostly established protocols
  and would flatter every undated row.
- **Launch odds** — a logistic fit of "records a token" on age over the 645 protocols with a
  listing date, not hand-picked bands.
- **Dropped after testing:** per-category multiples (with size, growth and age in, they add nothing
  on either held-out test) and chain count (fitted weight ~0.00 on every split).

Held-out checks, run at run time on the same peers: the fitted value is typically off by a factor
of **×2.78 walk-forward** (fit before 2024-06-01, test after) to **×3.60 five-fold mean** — against
×4.69 / ×4.84 for a flat peer multiple. A noise control (the same walk-forward fit with a
hash-derived random feature added) gives ×2.81, within noise of the real model, so small differences
between variants are not evidence. The launch odds beat the base rate on the five-fold log-loss
(0.6321 vs 0.6953) and on the walk-forward split (0.6796 vs 0.9871) — the base rate fitted on older
protocols is badly wrong for the newer protocols, which mostly record no token yet. The odds are
still the weaker half of the model. Valuations are noisy; every implied value is an order of
magnitude, not a price.

The board ranks only genuine pre-token protocols: the watchlist's own exclusion rule (no wrapped,
staked or bridged product, no exchange, no versioned pool) applied to every row. All 40 watchlist
protocols are covered, plus 158 more genuine pre-token protocols — 198 rows. 144 pre-token products
were left out as wrapped, staked or bridged. Live-token protocols are set aside with their market
caps shown. Top implied value: Steakhouse Financial, $28,522,632. Median: $3,104,529. Bottom:
Mezzanine, $635,766.

## Farm plans

Every row carries a 7-step plan derived from the protocol's own record (category, chains, TVL, age):
a fresh wallet, the category's one action with its capital and gas (Ethereum mainnet costs an order
of magnitude more than the other chains — a labelled estimate), a weekly qualifying action, a hold
window, a points check, a safe claim step, and a costed verdict as the last step: the capital, the
gas, the minutes a week, the hold days, and the model's price for the launch. The detail view also
carries a sandbox: move the 7d growth and watch the fitted value move.

## How to run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`.
Deterministic: no clock, no randomness — two runs write identical bytes.

## Licence

MIT — see `LICENSE`.

# makefun-token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hyh120942-lang/makefun-token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hyh120942-lang/makefun-token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar: every pre-token protocol in the sealed DefiLlama snapshot, ranked by a fitted expected value, each with a costed farm plan. The size curve is fitted at run time on the snapshot's own 128 live-token comps (log market cap on log TVL); it beats the flat 0.25× TVL baseline on two blind tests (leave-one-out 1.223 vs 1.591, walk-forward 1.069 vs 1.413). Fitted growth, fitted log-age, a Huber-robust fit and a per-category multiple were tested the same way and dropped: none beats the size-only curve on both tests. Expected value is the fitted value weighted by the peer launch rate — the share of protocols in the same age band that already record a token, smoothed toward the 19.0% base rate (bands run 6% under 6 months, 15% at 6–12 months, 13% at 1–2 years, 17% at 2–3 years, 28% over 3 years, 31% unknown). That rate was validated by two 5-fold cross-validations with different seeds (AUC 0.646 / 0.652, Brier 0.146 / 0.146 against a 0.154 base-rate Brier); it is a cross-sectional peer rate, not a timing forecast. The board covers all 40 watchlist protocols plus 158 early finds below the floor, ranks 198 rows, and the verdicts now separate the board (farm 30 / thin 129 / skip 39, at $2M / $400K of expected value) instead of calling almost everything a farm. The dashboard accounts for all 758 protocols in a ledger — 198 ranked, 144 live at market value, 272 carrying a token id or symbol but no market cap, 144 pre-token set aside with a reason — and every farm plan is built from the protocol's own record (category, chains, capital, age, odds, verdict), with the farm economics stated on each detail view.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=hyh120942-lang&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

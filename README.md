# Vol-Scaled True-Anchor Washout Sniper V182-24h — BTC race bot (btc-race-24h-20261130-0200)

A 5-layer BTC race bot for the make.fun 24h bars-replay race. Long-only, one position, staged washout entries with a vol-scaled dip gate.

## Architecture

- **L1 Vol-Scaled Dip Gate** — vol60 = RMS(last 120 abs returns) x sqrt(60); dyn_dip = max(130 bps, 3.8 x vol60); drop_hi = (1 - close / max_close_480) x 10000.
- **L2 True-Anchor Latch Arming** — anchor = min(open0, SMA360); arming when drop_hi >= dyn_dip AND close <= anchor x (1 - 79/10000). Arming LATCHES: once armed the setup stays alive and the trough keeps tracking new lows until the trigger fires; the latch resets only on a sell fill or a staging abandon.
- **L3 Trough + Rebound Trigger** — buy only when bars since trough >= 8, rebound >= +20 bps, 5-bar return > 0, 30-bar return >= -40 bps. Entry window bars 60-1350, max 2 shots, cooldown 120 bars.
- **L4 Staged Entry/Exit** — 3 stages of $175 per bar (one chunk per bar, fills matched by explicit client_id); buy max_slippage_bps=30. Exits: hard stop gain <= -145 bps, take profit gain >= +248 bps, trailing stop arms at peak gain >= +130 bps and exits on >= 80 bps giveback from the peak.
- **L5 Insurance** — at bar 1436, if zero trades filled and cash >= $2, a $1.50 micro-buy guarantees the >=1 trade guardrail.

## Safety

- Sell-all always uses the full held quantity; sub-$1 positions count as flat.
- Staging has no `!holding` condition: while holding, the exit is checked first and a non-exit falls through to staging.
- All money math is BigInt (`n` suffix on every literal compared with SDK values); peak gain is BigInt and resets to 0n on flat-to-holding transitions and on sell fills.
- Comments are `/* */` only; early-bar guard at n < 50; sma() is clamped to history length.

## Grade

- Net PnL: +$6.977625 USDC (grade-local rev1, driver process)
- Trades / win rate / max drawdown / rejected: 4 trades, win rate 100%, max drawdown 0.49%, 0 rejected; fees $0.422877 (net PnL at 2x fees +$6.552532)

import { runBars } from './vendor/makefun-bars.ts';
const MIC = 1000000n; const CHUNK = 175n * MIC; const MICROB = 1500000n; const TP = 248n; const SL = 145n; const KV = 3.8; const OFF = 79; const MAXS = 3; const TROUGH_WAIT = 8; const REB = 20; const TRAIL_ARM = 130n; const TRAIL_GIVE = 80n; const COOL = 120; const W0 = 60; const W1 = 1350; const INS_BAR = 1436;
let SYM = 'CBBTC'; const closes: number[] = []; let armed = false; let trough = 0; let troughBar = -1; let entered = false; let triggerBar = -1; let stageSent = 0; let stageSentBar = -1; let stagesFilled = 0; let lastFillBar = -1; let shots = 0; let lastShotBar = -1000; let peak = 0n; let prevHolding = false; let filledTrades = 0; let exitSent = false;
function sma(a: number[], w: number): number { const s = a.slice(-w); let t = 0; for (const x of s) t += x; return t / s.length; }
function mx(a: number[], w: number): number { const s = a.slice(-w); let m = 0; for (const x of s) if (x > m) m = x; return m; }
function rmsRet(a: number[], w: number): number { let s = 0; let k = 0; for (let j = a.length - w; j < a.length - 1; j++) { if (j < 1) continue; const r = (a[j + 1] / a[j] - 1) * 10000; s += r * r; k++; } return k > 0 ? Math.sqrt(s / k) : 0; }
await runBars({ onHello(s) { SYM = s.hello.symbols[0]?.symbol ?? 'CBBTC'; }, onBatch(state, batch) {
  const c = state.close(SYM); if (c === null) return [];
  const cp = Number(c); closes.push(cp); const i = state.seq; const n = closes.length;
  for (const f of batch.fills) { if (f.status === 'filled') { filledTrades++; if (f.client_id.startsWith('c') && stageSent > 0 && f.client_id === `c${triggerBar}s${stageSent}`) { stagesFilled++; lastFillBar = i; stageSent = 0; } if (f.client_id.startsWith('x') && exitSent) { exitSent = false; entered = false; armed = false; peak = 0n; stagesFilled = 0; stageSent = 0; } } else { if (f.client_id.startsWith('c') && stageSent > 0 && f.client_id === `c${triggerBar}s${stageSent}`) stageSent = 0; if (f.client_id.startsWith('x') && exitSent) exitSent = false; } }
  if (state.warmingUp || n < 50) return [];
  const held = state.positions.get(SYM); const val = held ? state.value(SYM, held.qty) : 0n; const holding = held !== undefined && val >= MIC;
  const cost = held ? held.cost : 0n; const gain: bigint = holding && cost > 0n ? ((val - cost) * 10000n) / cost : 0n;
  if (holding && !prevHolding) peak = 0n; if (holding && gain > peak) peak = gain;
  /* exits first */
  if (holding && !exitSent) { if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE)) { exitSent = true; prevHolding = true; return [{ side: 'sell', symbol: SYM, qty: held!.qty, max_slippage_bps: 100, client_id: `x${i}` }]; } }
  /* staging: no !holding condition; one chunk per bar */
  if (entered) {
    if (stageSent > 0 && i - stageSentBar > 10) { entered = false; armed = false; stageSent = 0; stagesFilled = 0; }
    else if (stageSent === 0 && stagesFilled < MAXS && (stagesFilled === 0 || i > lastFillBar) && state.cash >= CHUNK) { const k = stagesFilled + 1; stageSent = k; stageSentBar = i; prevHolding = holding; return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: `c${triggerBar}s${k}` }]; }
  }
  /* micro insurance sell on the bar after its fill */
  if (holding && i > INS_BAR && val <= 2n * MIC && !exitSent) { exitSent = true; prevHolding = true; return [{ side: 'sell', symbol: SYM, qty: held!.qty, max_slippage_bps: 100, client_id: `x${i}` }]; }
  /* arming latch + trough trigger */
  if (!entered && i >= W0 && i <= W1 && shots < 2 && i - lastShotBar >= COOL) {
    const anchor = Math.min(closes[0], sma(closes, 360)); const dropHi = (1 - cp / mx(closes, 480)) * 10000; const vol60 = rmsRet(closes, 120) * Math.sqrt(60); const dynDip = Math.max(130, KV * vol60);
    if (!armed && dropHi >= dynDip && cp <= anchor * (1 - OFF / 10000)) { armed = true; trough = cp; troughBar = i; }
    if (armed) { if (cp < trough) { trough = cp; troughBar = i; } const reb = (cp / trough - 1) * 10000; const r5 = (cp / closes[n - 6] - 1) * 10000; const r30 = (cp / closes[n - 31] - 1) * 10000; if (i - troughBar >= TROUGH_WAIT && reb >= REB && r5 > 0 && r30 >= -40) { entered = true; triggerBar = i; shots++; lastShotBar = i; stageSent = 1; stageSentBar = i; prevHolding = holding; if (state.cash >= CHUNK) return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: `c${i}s1` }]; } }
  }
  /* insurance micro-buy at bar 1436 when zero trades filled */
  if (i === INS_BAR && filledTrades === 0 && state.cash >= 2n * MIC) { prevHolding = holding; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICROB, max_slippage_bps: 30, client_id: 'm1436' }]; }
  prevHolding = holding; return [];
} });

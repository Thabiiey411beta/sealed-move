/**
 * Sealed Miner — idle tycoon engine (pure logic, no React, no DOM).
 *
 * Design borrowed from the genre's best (Idle Miner Tycoon, AdVenture
 * Capitalist, Egg Inc, Cookie Clicker), all original numbers/copy:
 *  - 7 production floors with geometric cost growth (~1.15x)
 *  - ore flows floor -> elevator -> warehouse -> coins; the elevator and
 *    warehouse are upgradeable bottlenecks (the Idle Miner chain)
 *  - managers automate a floor's hauling; without one you collect by hand
 *  - milestone multipliers at 10/25/50/100/200 units (output doubles)
 *  - research upgrades, goals/contracts with rewards
 *  - prestige: cash out for Sealed Shares, permanent +% production
 *  - offline earnings from the automated chain, capped
 *
 * This module is also bundled by scripts/simulate-pacing.mjs to verify
 * pacing (first manager ~2 min, second floor ~5 min, prestige 30-60 min).
 */

export interface FloorDef {
  id: string;
  name: string;
  glyph: string;
  blurb: string;
  baseCost: number;
  costGrowth: number;
  /** ore (coins) per second per unit, before multipliers */
  baseRate: number;
  managerName: string;
  managerTitle: string;
  managerCost: number;
  color: string;
}

export const FLOORS: FloorDef[] = [
  { id: "pick", name: "Hand Pick Crew", glyph: "⛏️", blurb: "Picks, buckets and optimism.", baseCost: 15, costGrowth: 1.15, baseRate: 0.7, managerName: "Piet", managerTitle: "Shift Boss", managerCost: 180, color: "#c98a4b" },
  { id: "gpu", name: "GPU Rig Floor", glyph: "🖥️", blurb: "Six cards and a desk fan, times a hundred.", baseCost: 420, costGrowth: 1.15, baseRate: 6, managerName: "Lerato", managerTitle: "Rig Wrangler", managerCost: 1600, color: "#5cc8ff" },
  { id: "asic", name: "ASIC Hall", glyph: "🧱", blurb: "Loud, hot, relentless.", baseCost: 6500, costGrowth: 1.15, baseRate: 48, managerName: "Kabelo", managerTitle: "Hall Foreman", managerCost: 22000, color: "#ff9f5c" },
  { id: "solar", name: "Solar Mining Farm", glyph: "☀️", blurb: "Free sun, expensive panels.", baseCost: 82000, costGrowth: 1.15, baseRate: 340, managerName: "Ayanda", managerTitle: "Farm Manager", managerCost: 280000, color: "#ffd60a" },
  { id: "dc", name: "Data Centre", glyph: "🏢", blurb: "A warehouse that hums in B-flat.", baseCost: 980000, costGrowth: 1.15, baseRate: 2600, managerName: "Thandi", managerTitle: "Centre Director", managerCost: 3400000, color: "#7c5cff" },
  { id: "quantum", name: "Quantum Vault", glyph: "⚛️", blurb: "Physics is a suggestion.", baseCost: 13000000, costGrowth: 1.15, baseRate: 19500, managerName: "Dr. Molefe", managerTitle: "Vault Keeper", managerCost: 45000000, color: "#2ee6a8" },
  { id: "orbital", name: "Orbital Relay Mine", glyph: "🛰️", blurb: "Hashes from low Earth orbit.", baseCost: 195000000, costGrowth: 1.15, baseRate: 150000, managerName: "Zanele", managerTitle: "Flight Director", managerCost: 680000000, color: "#ff7ad9" },
];

export const MILESTONES = [10, 25, 50, 100, 200, 400];

export interface UpgradeDef {
  id: string;
  name: string;
  glyph: string;
  blurb: string;
  cost: number;
  /** human-readable unlock condition */
  unlockLabel: string;
  unlocked: (s: GameState) => boolean;
  apply: (m: Multipliers) => void;
}

export interface Multipliers {
  tap: number;
  all: number;
  floor: number[]; // per-floor extra multiplier
  offlineRate: number; // 0..1 fraction of automated rate while away
  offlineCapHours: number;
  elevator: number;
  warehouse: number;
}

export const UPGRADES: UpgradeDef[] = [
  { id: "picks2", name: "Reinforced Picks", glyph: "🔨", blurb: "Tap power x3.", cost: 350, unlockLabel: "Own 5 Hand Pick Crews", unlocked: (s) => s.units[0] >= 5, apply: (m) => { m.tap *= 3; } },
  { id: "coffee", name: "Coffee & Rusks", glyph: "☕", blurb: "All production +50%.", cost: 2500, unlockLabel: "Earn 5K lifetime coins", unlocked: (s) => s.lifetimeCoins >= 5000, apply: (m) => { m.all *= 1.5; } },
  { id: "gpu2", name: "Overclocked Cards", glyph: "🔥", blurb: "GPU Rig Floor output x2.", cost: 9000, unlockLabel: "Own 10 GPU Rig Floors", unlocked: (s) => s.units[1] >= 10, apply: (m) => { m.floor[1] *= 2; } },
  { id: "night", name: "Night Shift Roster", glyph: "🌙", blurb: "Offline earnings rate 50% → 75%.", cost: 30000, unlockLabel: "Hire 2 managers", unlocked: (s) => s.managers.filter(Boolean).length >= 2, apply: (m) => { m.offlineRate = Math.max(m.offlineRate, 0.75); } },
  { id: "asic2", name: "Immersion Cooling", glyph: "🧊", blurb: "ASIC Hall output x2.", cost: 160000, unlockLabel: "Own 10 ASIC Halls", unlocked: (s) => s.units[2] >= 10, apply: (m) => { m.floor[2] *= 2; } },
  { id: "lift2", name: "Express Elevator Motors", glyph: "🛗", blurb: "Elevator capacity x2.", cost: 400000, unlockLabel: "Elevator level 3", unlocked: (s) => s.elevatorLevel >= 3, apply: (m) => { m.elevator *= 2; } },
  { id: "solar2", name: "Sun-Tracking Panels", glyph: "🌻", blurb: "Solar Farm output x2.", cost: 1800000, unlockLabel: "Own 10 Solar Farms", unlocked: (s) => s.units[3] >= 10, apply: (m) => { m.floor[3] *= 2; } },
  { id: "union", name: "Happy Crews, Full Bellies", glyph: "🍲", blurb: "All production x2.", cost: 6000000, unlockLabel: "Earn 10M lifetime coins", unlocked: (s) => s.lifetimeCoins >= 1e7, apply: (m) => { m.all *= 2; } },
  { id: "dc2", name: "Liquid-Cooled Aisles", glyph: "💧", blurb: "Data Centre output x2.", cost: 25000000, unlockLabel: "Own 10 Data Centres", unlocked: (s) => s.units[4] >= 10, apply: (m) => { m.floor[4] *= 2; } },
  { id: "vault2", name: "Cryogenic Vaults", glyph: "❄️", blurb: "Quantum Vault output x2. Offline cap 8h → 16h.", cost: 300000000, unlockLabel: "Own 5 Quantum Vaults", unlocked: (s) => s.units[5] >= 5, apply: (m) => { m.floor[5] *= 2; m.offlineCapHours = Math.max(m.offlineCapHours, 16); } },
  { id: "gloves", name: "Golden Gloves", glyph: "🧤", blurb: "Tap power x5.", cost: 50000000, unlockLabel: "Tap 500 times", unlocked: (s) => s.taps >= 500, apply: (m) => { m.tap *= 5; } },
  { id: "orbital2", name: "Laser Uplink", glyph: "📡", blurb: "Orbital Relay output x2.", cost: 4000000000, unlockLabel: "Own 5 Orbital Relays", unlocked: (s) => s.units[6] >= 5, apply: (m) => { m.floor[6] *= 2; } },
];

export interface GoalDef {
  id: string;
  label: string;
  reward: number;
  done: (s: GameState) => boolean;
  progress: (s: GameState) => string;
}

export const GOALS: GoalDef[] = [
  { id: "g1", label: "Own 10 Hand Pick Crews", reward: 150, done: (s) => s.units[0] >= 10, progress: (s) => `${Math.min(s.units[0], 10)}/10` },
  { id: "g2", label: "Hire your first manager", reward: 300, done: (s) => s.managers.some(Boolean), progress: (s) => `${s.managers.filter(Boolean).length}/1` },
  { id: "g3", label: "Unlock the GPU Rig Floor", reward: 600, done: (s) => s.units[1] >= 1, progress: (s) => `${Math.min(s.units[1], 1)}/1` },
  { id: "g4", label: "Earn 25K lifetime coins", reward: 2500, done: (s) => s.lifetimeCoins >= 25000, progress: (s) => `${fmt(s.lifetimeCoins)}/25K` },
  { id: "g5", label: "Automate 3 floors", reward: 8000, done: (s) => s.managers.filter(Boolean).length >= 3, progress: (s) => `${s.managers.filter(Boolean).length}/3` },
  { id: "g6", label: "Unlock the ASIC Hall", reward: 12000, done: (s) => s.units[2] >= 1, progress: (s) => `${Math.min(s.units[2], 1)}/1` },
  { id: "g7", label: "Reach Elevator level 4", reward: 60000, done: (s) => s.elevatorLevel >= 4, progress: (s) => `${s.elevatorLevel}/4` },
  { id: "g8", label: "Earn 2M lifetime coins", reward: 200000, done: (s) => s.lifetimeCoins >= 2e6, progress: (s) => `${fmt(s.lifetimeCoins)}/2M` },
  { id: "g9", label: "Cash out (prestige) once", reward: 500000, done: (s) => s.prestiges >= 1, progress: (s) => `${s.prestiges}/1` },
  { id: "g10", label: "Unlock the Quantum Vault", reward: 5000000, done: (s) => s.units[5] >= 1, progress: (s) => `${Math.min(s.units[5], 1)}/1` },
  { id: "g11", label: "Own 100 units on one floor", reward: 2000000, done: (s) => s.units.some((u) => u >= 100), progress: (s) => `${Math.max(...s.units)}/100` },
  { id: "g12", label: "Earn 500M lifetime coins", reward: 50000000, done: (s) => s.lifetimeCoins >= 5e8, progress: (s) => `${fmt(s.lifetimeCoins)}/500M` },
];

export interface GameState {
  version: number;
  coins: number;
  units: number[];
  /** ore stored on each floor waiting to be hauled (coins value) */
  stored: number[];
  managers: boolean[];
  elevatorLevel: number;
  warehouseLevel: number;
  upgrades: string[];
  goalsClaimed: string[];
  /** Sealed Shares from prestige; each = +3% production, permanent */
  shares: number;
  prestiges: number;
  lifetimeCoins: number;
  runCoins: number;
  taps: number;
  startedAt: number;
  lastSeenAt: number;
}

export const SAVE_KEY = "sealed-miner-tycoon-v2";
export const SHARE_BONUS = 0.03;

export function newGame(now = Date.now()): GameState {
  return {
    version: 2,
    coins: 15,
    units: FLOORS.map(() => 0),
    stored: FLOORS.map(() => 0),
    managers: FLOORS.map(() => false),
    elevatorLevel: 1,
    warehouseLevel: 1,
    upgrades: [],
    goalsClaimed: [],
    shares: 0,
    prestiges: 0,
    lifetimeCoins: 0,
    runCoins: 0,
    taps: 0,
    startedAt: now,
    lastSeenAt: now,
  };
}

export function multipliers(s: GameState): Multipliers {
  const m: Multipliers = {
    tap: 1,
    all: 1 + s.shares * SHARE_BONUS,
    floor: FLOORS.map(() => 1),
    offlineRate: 0.5,
    offlineCapHours: 8,
    elevator: 1,
    warehouse: 1,
  };
  for (const u of UPGRADES) if (s.upgrades.includes(u.id)) u.apply(m);
  return m;
}

/** milestone multiplier: doubles at each threshold reached */
export function milestoneMult(units: number): number {
  let mult = 1;
  for (const t of MILESTONES) if (units >= t) mult *= 2;
  return mult;
}

export function nextMilestone(units: number): number | null {
  for (const t of MILESTONES) if (units < t) return t;
  return null;
}

/** ore/sec a floor produces into its storage */
export function floorRate(s: GameState, i: number, m = multipliers(s)): number {
  return s.units[i] * FLOORS[i].baseRate * milestoneMult(s.units[i]) * m.floor[i] * m.all;
}

export function totalFloorRate(s: GameState, m = multipliers(s)): number {
  return FLOORS.reduce((sum, _f, i) => sum + floorRate(s, i, m), 0);
}

/** storage cap per floor: ~2 minutes of its own production (min 50) */
export function storageCap(s: GameState, i: number, m = multipliers(s)): number {
  return Math.max(50, floorRate(s, i, m) * 120);
}

/** elevator throughput cap, coins/sec */
export function elevatorCap(s: GameState, m = multipliers(s)): number {
  return 30 * Math.pow(3.2, s.elevatorLevel - 1) * m.elevator;
}

export function warehouseCap(s: GameState, m = multipliers(s)): number {
  return 26 * Math.pow(3.2, s.warehouseLevel - 1) * m.warehouse;
}

export function elevatorUpgradeCost(s: GameState): number {
  return Math.round(350 * Math.pow(4.2, s.elevatorLevel - 1));
}

export function warehouseUpgradeCost(s: GameState): number {
  return Math.round(300 * Math.pow(4.2, s.warehouseLevel - 1));
}

/**
 * Automated coin income/sec: only manager-run floors haul automatically,
 * and the elevator + warehouse caps throttle the whole chain.
 */
export function automatedRate(s: GameState, m = multipliers(s)): number {
  const managed = FLOORS.reduce(
    (sum, _f, i) => sum + (s.managers[i] ? floorRate(s, i, m) : 0),
    0,
  );
  return Math.min(managed, elevatorCap(s, m), warehouseCap(s, m));
}

/** which link in the chain is the bottleneck right now */
export function bottleneck(s: GameState, m = multipliers(s)): "floors" | "elevator" | "warehouse" | "managers" {
  const managed = FLOORS.reduce((sum, _f, i) => sum + (s.managers[i] ? floorRate(s, i, m) : 0), 0);
  const unmanaged = totalFloorRate(s, m) - managed;
  if (managed <= elevatorCap(s, m) && managed <= warehouseCap(s, m)) {
    return unmanaged > managed && unmanaged > 0 ? "managers" : "floors";
  }
  return elevatorCap(s, m) <= warehouseCap(s, m) ? "elevator" : "warehouse";
}

export function tapValue(s: GameState, m = multipliers(s)): number {
  return Math.max(1, Math.round((1 + totalFloorRate(s, m) * 0.04) * m.tap));
}

/** cost of buying `qty` more units of floor i (geometric series) */
export function bulkCost(s: GameState, i: number, qty: number): number {
  const f = FLOORS[i];
  const first = f.baseCost * Math.pow(f.costGrowth, s.units[i]);
  if (qty <= 0) return 0;
  return (first * (Math.pow(f.costGrowth, qty) - 1)) / (f.costGrowth - 1);
}

/** max units of floor i affordable with current coins (at least 0) */
export function maxAffordable(s: GameState, i: number): number {
  const f = FLOORS[i];
  const first = f.baseCost * Math.pow(f.costGrowth, s.units[i]);
  if (s.coins < first) return 0;
  const n = Math.floor(
    Math.log(1 + (s.coins * (f.costGrowth - 1)) / first) / Math.log(f.costGrowth),
  );
  return Math.max(0, Math.min(n, 10000));
}

/**
 * Advance the simulation by dt seconds (mutates a copy semantics: caller
 * passes a draft). Floors produce into storage (capped). Manager floors
 * haul through elevator+warehouse caps into coins. Unmanaged ore waits
 * for a manual collect.
 */
export function advance(s: GameState, dt: number): void {
  if (dt <= 0) return;
  const m = multipliers(s);
  for (let i = 0; i < FLOORS.length; i++) {
    if (s.units[i] === 0) continue;
    s.stored[i] = Math.min(storageCap(s, i, m), s.stored[i] + floorRate(s, i, m) * dt);
  }
  // haul managed ore through the chain
  let budget = Math.min(elevatorCap(s, m), warehouseCap(s, m)) * dt;
  let hauled = 0;
  for (let i = 0; i < FLOORS.length && budget > 0; i++) {
    if (!s.managers[i] || s.stored[i] <= 0) continue;
    const take = Math.min(s.stored[i], budget);
    s.stored[i] -= take;
    budget -= take;
    hauled += take;
  }
  if (hauled > 0) earn(s, hauled);
}

export function earn(s: GameState, amount: number): void {
  s.coins += amount;
  s.lifetimeCoins += amount;
  s.runCoins += amount;
}

/** manual collect: hand-carry a floor's stored ore straight to coins */
export function collectFloor(s: GameState, i: number): number {
  const amount = s.stored[i];
  if (amount <= 0) return 0;
  s.stored[i] = 0;
  earn(s, amount);
  return amount;
}

export function buyUnits(s: GameState, i: number, qty: number): boolean {
  const cost = bulkCost(s, i, qty);
  if (qty <= 0 || s.coins < cost) return false;
  s.coins -= cost;
  s.units[i] += qty;
  return true;
}

/** shares a prestige right now would grant */
export function prestigeShares(s: GameState): number {
  return Math.floor(20 * Math.sqrt(s.runCoins / 1e6));
}

export const PRESTIGE_MIN_RUN_COINS = 1e6;

/** prestige reset: keep shares/upgrades? No — classic: keep shares + goals, reset empire. Research resets too (Egg Inc style), shares make the next run faster. */
export function prestige(s: GameState): number {
  const gained = prestigeShares(s);
  if (gained <= 0) return 0;
  const keep = {
    shares: s.shares + gained,
    prestiges: s.prestiges + 1,
    lifetimeCoins: s.lifetimeCoins,
    goalsClaimed: s.goalsClaimed,
    taps: s.taps,
    startedAt: s.startedAt,
  };
  const fresh = newGame();
  Object.assign(s, fresh, keep, { lastSeenAt: Date.now() });
  return gained;
}

/** offline earnings for an absence, from the automated chain only */
export function offlineEarnings(s: GameState, elapsedSec: number): { amount: number; cappedSec: number } {
  const m = multipliers(s);
  const capSec = m.offlineCapHours * 3600;
  const cappedSec = Math.min(elapsedSec, capSec);
  const rate = automatedRate(s, m);
  // no managers yet? crews still trickle a little by hand
  const fallback = rate === 0 ? totalFloorRate(s, m) * 0.1 : rate;
  return { amount: fallback * cappedSec * m.offlineRate, cappedSec };
}

/** big-number formatting: 1.23K / 4.56M / 7.89B / T / Qa / Qi / Sx */
export function fmt(n: number): string {
  if (!isFinite(n)) return "∞";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs < 1000) return sign + (abs % 1 === 0 ? String(abs) : abs.toFixed(abs < 10 ? 1 : 0));
  const units = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  let tier = Math.floor(Math.log10(abs) / 3);
  if (tier > units.length) tier = units.length;
  const scaled = abs / Math.pow(1000, tier);
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  return `${sign}${scaled.toFixed(digits)}${units[tier - 1]}`;
}

export function fmtRate(n: number): string {
  return `${fmt(n)}/sec`;
}

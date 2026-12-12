/**
 * Pacing simulation for the Sealed Miner idle economy.
 * Bundles the real engine (src/game/engine.ts) with esbuild, then plays a
 * greedy active player: taps 1.5x/sec for the first 5 minutes, collects
 * unmanaged floors every few seconds, buys the best payback available
 * (units, managers, elevator/warehouse when bottlenecked, research).
 * Run: node scripts/simulate-pacing.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = join(mkdtempSync(join(tmpdir(), "sm-engine-")), "engine.mjs");
execFileSync("npx", ["esbuild", "src/game/engine.ts", "--bundle", "--format=esm", `--outfile=${out}`], {
  stdio: "inherit",
});
const E = await import(out);

const s = E.newGame(0);
const marks = {};
const mark = (key, t) => { if (!(key in marks)) marks[key] = t; };

const DT = 1; // 1s steps
const HORIZON = 90 * 60;
for (let t = 0; t <= HORIZON; t += DT) {
  // active play: tapping early, manual collects
  if (t < 300) E.earn(s, E.tapValue(s) * 1.5 * DT), (s.taps += 1.5);
  if (t % 4 === 0) for (let i = 0; i < E.FLOORS.length; i++) if (!s.managers[i]) E.collectFloor(s, i);
  E.advance(s, DT);

  // claim goals
  for (const g of E.GOALS) {
    if (!s.goalsClaimed.includes(g.id) && g.done(s)) {
      s.goalsClaimed.push(g.id);
      E.earn(s, g.reward);
    }
  }

  // greedy purchases, best payback first, repeat while affordable
  for (let guard = 0; guard < 60; guard++) {
    const options = [];
    const m = E.multipliers(s);
    for (let i = 0; i < E.FLOORS.length; i++) {
      const cost = E.bulkCost(s, i, 1);
      const gain = E.FLOORS[i].baseRate * E.milestoneMult(s.units[i] + 1) * m.floor[i] * m.all;
      options.push({ kind: "unit", i, cost, payback: cost / Math.max(gain, 1e-9) });
      if (!s.managers[i] && s.units[i] > 0) {
        // manager unlocks automation of current floor output
        const gainM = Math.max(E.floorRate(s, i, m), 0.5);
        options.push({ kind: "manager", i, cost: E.FLOORS[i].managerCost, payback: E.FLOORS[i].managerCost / gainM });
      }
    }
    const bn = E.bottleneck(s, m);
    if (bn === "elevator") options.push({ kind: "elevator", cost: E.elevatorUpgradeCost(s), payback: 60 });
    if (bn === "warehouse") options.push({ kind: "warehouse", cost: E.warehouseUpgradeCost(s), payback: 60 });
    for (const u of E.UPGRADES) {
      if (!s.upgrades.includes(u.id) && u.unlocked(s)) {
        options.push({ kind: "upgrade", id: u.id, cost: u.cost, payback: u.cost / Math.max(E.automatedRate(s, m) + E.totalFloorRate(s, m) * 0.3, 1) });
      }
    }
    options.sort((a, b) => a.payback - b.payback);
    const pick = options.find((o) => s.coins >= o.cost);
    if (!pick) break;
    // don't buy junk units with terrible payback while saving for a floor unlock
    s.coins -= pick.cost;
    if (pick.kind === "unit") s.units[pick.i] += 1;
    else if (pick.kind === "manager") s.managers[pick.i] = true;
    else if (pick.kind === "elevator") s.elevatorLevel += 1;
    else if (pick.kind === "warehouse") s.warehouseLevel += 1;
    else if (pick.kind === "upgrade") s.upgrades.push(pick.id);
  }

  if (s.managers.some(Boolean)) mark("firstManager", t);
  if (s.units[1] >= 1) mark("secondFloor(GPU)", t);
  if (s.units[2] >= 1) mark("asicHall", t);
  if (s.units[3] >= 1) mark("solarFarm", t);
  if (s.units[4] >= 1) mark("dataCentre", t);
  if (s.runCoins >= E.PRESTIGE_MIN_RUN_COINS) mark("prestigeAvailable(1M run)", t);
  if (E.prestigeShares(s) >= 40) mark("prestigeMeaningful(40 shares)", t);
  if (t % 600 === 0) {
    console.log(
      `t=${String(Math.floor(t / 60)).padStart(2)}m coins=${E.fmt(s.coins)} auto=${E.fmtRate(E.automatedRate(s))} ` +
      `units=[${s.units.join(",")}] managers=${s.managers.filter(Boolean).length} lift=L${s.elevatorLevel} wh=L${s.warehouseLevel} ` +
      `runCoins=${E.fmt(s.runCoins)} sharesAvail=${E.prestigeShares(s)}`,
    );
  }
}
console.log("\nMilestones (greedy active player):");
for (const [k, v] of Object.entries(marks)) console.log(`  ${k}: ${(v / 60).toFixed(1)} min`);
console.log(`Final: units=[${s.units.join(",")}] lifetime=${E.fmt(s.lifetimeCoins)} auto=${E.fmtRate(E.automatedRate(s))}`);

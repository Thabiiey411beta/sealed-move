/**
 * Decoupled save system: persistence only, no game rules.
 * Engine (engine.ts) owns simulation; UI owns rendering; this module
 * owns localStorage read/write, migration, and offline-away detection.
 */
import { SAVE_KEY, newGame, offlineEarnings, type GameState } from "./engine";

export interface LoadedSave {
  game: GameState;
  offline: { amount: number; hours: number } | null;
}

export function loadSave(now = Date.now()): LoadedSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameState;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.units)) {
        const game = { ...newGame(now), ...parsed };
        const elapsed = (now - (parsed.lastSeenAt || now)) / 1000;
        game.lastSeenAt = now;
        if (elapsed > 120) {
          const { amount, cappedSec } = offlineEarnings(game, elapsed);
          if (amount >= 10) return { game, offline: { amount, hours: cappedSec / 3600 } };
        }
        return { game, offline: null };
      }
    }
    // migrate the old clicker save's coins, if any
    const legacy = Number(localStorage.getItem("sm-coins") ?? 0);
    const game = newGame(now);
    if (legacy > game.coins) game.coins = Math.floor(legacy);
    return { game, offline: null };
  } catch {
    return { game: newGame(now), offline: null };
  }
}

export function writeSave(game: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...game, lastSeenAt: Date.now() }));
  } catch {
    /* storage full/blocked: game continues in memory */
  }
}

export function wipeSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

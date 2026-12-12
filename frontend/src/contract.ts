import {
  BrowserProvider,
  Contract,
  type InterfaceAbi,
  type Signer,
  type TransactionReceipt,
} from "ethers";
import { CONTRACT_ABI, CONTRACT_ADDRESS } from "./config";

/**
 * Parsed getGame() return — real tuple order:
 * (player1, player2, winner, score1, score2, round, state,
 *  roundDeadline, move1In, move2In, resultHandle)
 * state: 0 Waiting, 1 Active, 2 AwaitingReveal, 3 Finished.
 * winner is address(0) until Finished; a Finished game with
 * winner = address(0) is a draw (or a cancelled waiting room if
 * player2 is also address(0)).
 * resultHandle is only meaningful / publicly decryptable in state 2.
 */
export interface GameState {
  player1: string;
  player2: string;
  winner: string;
  score1: number;
  score2: number;
  round: number;
  state: number;
  /** Unix seconds; claimTimeout opens after this in Active state. */
  roundDeadline: number;
  move1In: boolean;
  move2In: boolean;
  resultHandle: string;
}

export function getProvider(): BrowserProvider {
  if (!window.ethereum) throw new Error("No injected wallet found. Install MetaMask (or similar) and reload.");
  return new BrowserProvider(window.ethereum as never);
}

export async function getSigner(): Promise<Signer> {
  return getProvider().getSigner();
}

export async function getContract(withSigner = true): Promise<Contract> {
  const runner = withSigner ? await getSigner() : getProvider();
  return new Contract(CONTRACT_ADDRESS, CONTRACT_ABI as unknown as InterfaceAbi, runner);
}

export async function fetchGame(gameId: bigint): Promise<GameState> {
  const contract = await getContract(false);
  const g = await contract.getGame(gameId);
  // Support both named (tuple names) and positional returns.
  return {
    player1: String(g.player1 ?? g[0]),
    player2: String(g.player2 ?? g[1]),
    winner: String(g.winner ?? g[2]),
    score1: Number(g.score1 ?? g[3]),
    score2: Number(g.score2 ?? g[4]),
    round: Number(g.round ?? g[5]),
    state: Number(g.state ?? g[6]),
    roundDeadline: Number(g.roundDeadline ?? g[7]),
    move1In: Boolean(g.move1In ?? g[8]),
    move2In: Boolean(g.move2In ?? g[9]),
    resultHandle: String(g.resultHandle ?? g[10]),
  };
}

/** Extract gameId from a createGame() receipt via the GameCreated log. */
export async function gameIdFromReceipt(receipt: TransactionReceipt): Promise<bigint | null> {
  const contract = await getContract(false);
  for (const log of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(log);
      if (parsed?.name === "GameCreated") return BigInt(parsed.args.gameId ?? parsed.args[0]);
    } catch {
      /* not our log */
    }
  }
  return null;
}

const CUSTOM_ERROR_TEXT: Record<string, string> = {
  GameNotFound: "That game ID doesn't exist on-chain.",
  WrongState: "The game isn't in the right state for that action (it may have moved on — refresh).",
  NotAPlayer: "This wallet isn't a player in this game.",
  AlreadyMoved: "You've already sealed a move this round.",
  CannotJoinOwnGame: "You can't join your own game — share the game ID with your opponent.",
  DeadlineNotReached: "The round deadline hasn't passed yet, so timeout can't be claimed.",
  BadResult: "The decrypted result didn't verify on-chain.",
};

/** Human-readable error from wallet / ethers / relayer failures. */
export function describeError(err: unknown): string {
  const e = err as {
    code?: unknown;
    shortMessage?: string;
    reason?: string;
    message?: string;
    revert?: { name?: string };
  };
  if (e?.code === 4001 || e?.code === "ACTION_REJECTED") return "Transaction rejected in wallet.";
  const revertName = e?.revert?.name;
  if (revertName && CUSTOM_ERROR_TEXT[revertName]) return CUSTOM_ERROR_TEXT[revertName];
  const text = e?.shortMessage || e?.reason || e?.message || String(err);
  for (const [name, friendly] of Object.entries(CUSTOM_ERROR_TEXT)) {
    if (text.includes(name)) return friendly;
  }
  return text;
}

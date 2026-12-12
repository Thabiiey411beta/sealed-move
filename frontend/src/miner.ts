/**
 * Sealed Miner — confidential solo mining tycoon (headline mode).
 * Contract: contracts/SealedMiner.sol, ABI in abi/SealedMiner.json.
 * Balance + hashpower are euint64 (owner user-decryptable only), the
 * lucky-vein multiplier is contract-only encrypted, rig tiers are
 * submitted encrypted, and only the cash-out score is ever revealed.
 */
import { Contract, type InterfaceAbi } from "ethers";
import { getProvider, getSigner } from "./contract";

/** Deployed Sepolia address (deployments/sepolia-miner.json); env overrides. */
export const MINER_ADDRESS: string =
  (import.meta.env.VITE_MINER_ADDRESS as string | undefined)?.trim() ||
  "0x8Bc7c6Fd2a60e8b3027B435b1607b05D05FD321d";

export const isMinerConfigured = /^0x[0-9a-fA-F]{40}$/.test(MINER_ADDRESS);

export interface Rig {
  tier: number;
  name: string;
  glyph: string;
  cost: number;
  power: number;
  blurb: string;
}

export const RIGS: Rig[] = [
  { tier: 0, name: "GPU Rig", glyph: "🖥️", cost: 150, power: 25, blurb: "Six cards and a desk fan." },
  { tier: 1, name: "ASIC Miner", glyph: "🧱", cost: 750, power: 150, blurb: "Loud, hot, relentless." },
  { tier: 2, name: "Mining Farm", glyph: "🏭", cost: 4000, power: 900, blurb: "A warehouse that hums." },
  { tier: 3, name: "Quantum Array", glyph: "⚛️", cost: 20000, power: 5000, blurb: "Physics is a suggestion." },
];

export const MINER_STATES = ["Not started", "Mining", "Awaiting cash-out reveal", "Cashed out"];

/** Minimal accurate interface (full ABI: abi/SealedMiner.json in repo). */
export const MINER_ABI = [
  "function startMining()",
  "function claimYield()",
  "function buyRig(bytes32 encryptedTier, bytes inputProof)",
  "function cashOut()",
  "function finalizeCashOut(address player, bytes abiEncodedClearValues, bytes decryptionProof)",
  "function getMiner(address player) view returns (uint8 state, uint64 startedAt, uint64 lastClaimAt, uint64 finalScore, bytes32 balanceHandle, bytes32 hashpowerHandle, bytes32 scoreHandle)",
  "function totalMiners() view returns (uint256)",
  "event MiningStarted(address indexed player)",
  "event YieldClaimed(address indexed player)",
  "event RigPurchaseAttempted(address indexed player)",
  "event CashOutRequested(address indexed player, bytes32 scoreHandle)",
  "event CashOutFinalized(address indexed player, uint64 score)",
  "error AlreadyMining()",
  "error NotMining()",
  "error WrongState()",
] as unknown as InterfaceAbi;

export interface MinerState {
  state: number;
  startedAt: number;
  lastClaimAt: number;
  finalScore: bigint;
  balanceHandle: string;
  hashpowerHandle: string;
  scoreHandle: string;
}

export async function getMinerContract(withSigner = true): Promise<Contract> {
  const runner = withSigner ? await getSigner() : getProvider();
  return new Contract(MINER_ADDRESS, MINER_ABI, runner);
}

export async function fetchMiner(player: string): Promise<MinerState> {
  const contract = await getMinerContract(false);
  const m = await contract.getMiner(player);
  return {
    state: Number(m.state ?? m[0]),
    startedAt: Number(m.startedAt ?? m[1]),
    lastClaimAt: Number(m.lastClaimAt ?? m[2]),
    finalScore: BigInt(m.finalScore ?? m[3]),
    balanceHandle: String(m.balanceHandle ?? m[4]),
    hashpowerHandle: String(m.hashpowerHandle ?? m[5]),
    scoreHandle: String(m.scoreHandle ?? m[6]),
  };
}

/**
 * Zama relayer SDK wrapper (browser).
 *
 * Package: @zama-fhe/relayer-sdk@0.4.1 (pinned exactly — the version the
 * contract stack is proven with; do not bump without re-testing),
 * browser entry "@zama-fhe/relayer-sdk/web"
 * (the package has no root export; exports are ./web, ./node, ./bundle).
 * Flow per Zama docs: initSDK() once, then
 * createInstance({ ...SepoliaConfig, network: window.ethereum }), then
 * instance.createEncryptedInput(contract, user).add8(move).encrypt()
 * -> { handles: Uint8Array[], inputProof: Uint8Array }.
 * publicDecrypt(handles) -> { clearValues, abiEncodedClearValues, decryptionProof }.
 *
 * NOTE: the relayer SDK is deprecated upstream in favour of @zama-fhe/sdk
 * (different API; see frontend/README.md). 0.4.1 matches the proven
 * contract stack, so it stays for the sprint; migrating later means
 * rewriting this file only.
 *
 * The SDK is dynamically imported so the page (and the no-contract demo
 * state) loads even if the WASM bundle fails, and so first paint stays light.
 */
import { hexlify } from "ethers";
import type { MoveValue } from "./config";

type FhevmInstance = {
  createEncryptedInput: (
    contractAddress: string,
    userAddress: string,
  ) => {
    add8: (value: number | bigint) => {
      encrypt: () => Promise<{ handles: Uint8Array[]; inputProof: Uint8Array }>;
    };
  };
  publicDecrypt: (handles: (string | Uint8Array)[]) => Promise<{
    clearValues: Record<string, unknown>;
    abiEncodedClearValues: string;
    decryptionProof: string;
  }>;
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number,
  ) => {
    domain: Record<string, unknown>;
    types: Record<string, unknown>;
    message: Record<string, unknown>;
  };
  userDecrypt: (
    handles: { handle: string; contractAddress: string }[],
    privateKey: string,
    publicKey: string,
    signature: string,
    contractAddresses: string[],
    userAddress: string,
    startTimestamp: number,
    durationDays: number,
  ) => Promise<Record<string, unknown>>;
};

let instancePromise: Promise<FhevmInstance> | null = null;

async function getInstance(): Promise<FhevmInstance> {
  if (!window.ethereum) throw new Error("No injected wallet found (window.ethereum).");
  if (!instancePromise) {
    instancePromise = (async () => {
      const sdk = await import("@zama-fhe/relayer-sdk/web");
      await sdk.initSDK();
      const instance = await sdk.createInstance({
        ...sdk.SepoliaConfig,
        // SepoliaConfig omits `network`; bind it to the user's wallet provider.
        network: window.ethereum as never,
      });
      return instance as unknown as FhevmInstance;
    })().catch((err) => {
      instancePromise = null; // allow retry after a transient failure
      throw err;
    });
  }
  return instancePromise;
}

/** Encrypt a move (0 rock, 1 paper, 2 scissors) bound to contract + user. */
export async function encryptMove(
  contractAddress: string,
  userAddress: string,
  move: MoveValue,
): Promise<{ handle: string; inputProof: string }> {
  const fhevm = await getInstance();
  const encrypted = await fhevm
    .createEncryptedInput(contractAddress, userAddress)
    .add8(move)
    .encrypt();
  if (!encrypted.handles[0]) throw new Error("Encryption returned no handle.");
  return {
    handle: hexlify(encrypted.handles[0]),
    inputProof: hexlify(encrypted.inputProof),
  };
}

/**
 * Publicly decrypt handles the contract marked publicly decryptable.
 * Returns clear values plus the proof bundle finalizeRound() submits
 * on-chain for FHE.checkSignatures verification. Handle order matters:
 * the proof is bound to the exact order passed here.
 */
export async function publicDecryptHandles(handles: string[]): Promise<{
  clearValues: Record<string, unknown>;
  abiEncodedClearValues: string;
  decryptionProof: string;
}> {
  const fhevm = await getInstance();
  const result = await fhevm.publicDecrypt(handles);
  return {
    clearValues: result.clearValues as Record<string, unknown>,
    abiEncodedClearValues: result.abiEncodedClearValues,
    decryptionProof: result.decryptionProof,
  };
}

/** Encrypt a rig tier (0-3) bound to contract + user, so observers
 *  cannot tell which rig was bought — or whether it succeeded. */
export async function encryptTier(
  contractAddress: string,
  userAddress: string,
  tier: number,
): Promise<{ handle: string; inputProof: string }> {
  const fhevm = await getInstance();
  const encrypted = await fhevm
    .createEncryptedInput(contractAddress, userAddress)
    .add8(tier)
    .encrypt();
  if (!encrypted.handles[0]) throw new Error("Encryption returned no handle.");
  return {
    handle: hexlify(encrypted.handles[0]),
    inputProof: hexlify(encrypted.inputProof),
  };
}

/**
 * User-decrypt the player's OWN vault handles (balance + hashpower).
 * The contract ACLs those handles to the player only; the relayer
 * requires an EIP-712 signature from the player's wallet proving it.
 * Nobody else can do this for your handles. ACL grants can take a few
 * seconds to propagate after a transaction — callers should retry.
 */
export async function userDecryptVault(
  contractAddress: string,
  userAddress: string,
  handles: string[],
  signTypedData: (
    domain: Record<string, unknown>,
    types: Record<string, unknown>,
    value: Record<string, unknown>,
  ) => Promise<string>,
): Promise<Record<string, bigint>> {
  const fhevm = await getInstance();
  const keypair = fhevm.generateKeypair();
  const startTimestamp = Math.floor(Date.now() / 1000);
  const durationDays = 1;
  const eip712 = fhevm.createEIP712(
    keypair.publicKey,
    [contractAddress],
    startTimestamp,
    durationDays,
  );
  const types = { ...eip712.types } as Record<string, unknown>;
  delete types.EIP712Domain;
  const signature = await signTypedData(eip712.domain, types, eip712.message);
  const result = await fhevm.userDecrypt(
    handles.map((handle) => ({ handle, contractAddress })),
    keypair.privateKey,
    keypair.publicKey,
    signature.replace(/^0x/, ""),
    [contractAddress],
    userAddress,
    startTimestamp,
    durationDays,
  );
  const out: Record<string, bigint> = {};
  for (const [handle, value] of Object.entries(result)) out[handle] = BigInt(value as never);
  return out;
}

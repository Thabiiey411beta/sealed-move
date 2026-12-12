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

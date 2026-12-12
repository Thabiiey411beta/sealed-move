# Sealed Miner — Frontend

**Headline: Sealed Miner**, a proper solo idle mining tycoon (7 production
floors, managers, elevator/warehouse bottleneck chain, milestone
multipliers, research, contracts, offline earnings, prestige) with an
PixiJS sprite mine scene (GSAP tweens, Web Audio SFX) — plus an FHE-encrypted on-chain vault
(balance/hashpower/vein sealed; only the cash-out score revealed).
**Secondary tab: Sealed Move**, encrypted rock · paper · scissors.
Zama Protocol / FHEVM, **Ethereum Sepolia testnet only**, live at
https://sealed-move.vercel.app.

Game engine: `src/game/engine.ts` (pure logic); scene:
`src/game/MineScene.tsx`; pacing check:
`node scripts/simulate-pacing.mjs`. Unity port scaffold (not a build):
`../unity/`.

## Run / build

```sh
cd frontend
npm install        # pinned versions, see package.json
npm run dev        # http://localhost:5173
npm run build      # tsc --noEmit && vite build  -> dist/
npm run preview    # serve the production build locally
```

Node used for verification: v24.22.1, npm 10.9.4.

### Pinned dependencies (exact, verified 2026-12-12 via `npm view`)

| Package | Version | Role |
|---|---|---|
| `@zama-fhe/relayer-sdk` | `0.4.1` | Browser FHE encryption / public decryption (pinned exactly — matches the proven contract stack; do not bump without re-testing) |
| `ethers` | `6.17.0` | Wallet + contract calls |
| `react` / `react-dom` | `19.3.1` | UI |
| `vite` | `8.4.2` | Build/dev server |
| `@vitejs/plugin-react` | `6.3.1` | React plugin |
| `typescript` | `7.0.2` | Typecheck in `npm run build` |
| `@types/react` / `@types/react-dom` | `19.3.3` / `19.3.0` | Types |

## Wire the contract address (once deployed to Sepolia)

The frontend is already aligned to the real contract interface:
`CONTRACT_ABI` in `src/config.ts` is copied verbatim from
`sealed-move/abi/SealedMove.json`. Only the address is missing.

1. Copy `.env.example` to `.env.local` and set the deployed address
   (also recorded in `sealed-move/deployments/sepolia.json` after deploy):
   `VITE_CONTRACT_ADDRESS=0x...`
2. `npm run build`, then serve `dist/` from any static host **with
   cross-origin isolation headers** (the relayer SDK runs WASM/workers):
   `Cross-Origin-Opener-Policy: same-origin` and
   `Cross-Origin-Embedder-Policy: require-corp`.
   `vite.config.ts` already sets these for dev/preview; replicate on the host.
3. Play-test with two wallets holding Sepolia test ETH: create room →
   join by game ID → both seal moves → reveal → scores update → first to 3.

Until step 1 is done the UI runs in an honest demo state: it shows
"Contract not deployed yet", disables create/join/submit, and never fakes
games, scores, or results. Wallet connect + Sepolia switch still work.

## Contract interface (real, aligned 2026-12-12)

Source of truth: `sealed-move/abi/SealedMove.json` +
`hidden_files/contract-interface.md`. `src/config.ts` embeds that ABI
verbatim; `src/contract.ts` parses the real `getGame` tuple.

```solidity
createGame() returns (uint256 gameId)          // ids sequential from 0
joinGame(uint256 gameId)
cancelGame(uint256 gameId)                     // creator only, while waiting
submitMove(uint256 gameId, bytes32 encryptedMove, bytes inputProof) // externalEuint8, move 0/1/2
finalizeRound(uint256 gameId, bytes abiEncodedClearValues, bytes decryptionProof) // anyone
claimTimeout(uint256 gameId)                   // anyone, after round deadline
getGame(uint256 gameId) view returns (
  address player1, address player2, address winner,
  uint8 score1, uint8 score2, uint8 round,
  uint8 state,            // 0 Waiting, 1 Active, 2 AwaitingReveal, 3 Finished
  uint64 roundDeadline, bool move1In, bool move2In,
  bytes32 resultHandle)   // publicly decryptable only when state == 2
nextGameId() view returns (uint256)

event GameCreated(uint256 indexed gameId, address indexed player1)
event GameJoined(uint256 indexed gameId, address indexed player2)
event GameCancelled(uint256 indexed gameId)
event MoveSubmitted(uint256 indexed gameId, uint8 round, address indexed player)
event RoundReady(uint256 indexed gameId, uint8 round, bytes32 resultHandle)
event RoundFinalized(uint256 indexed gameId, uint8 round, uint8 result, uint8 score1, uint8 score2)
event GameFinished(uint256 indexed gameId, address indexed winner, uint8 score1, uint8 score2)
event TimeoutClaimed(uint256 indexed gameId, address indexed winner)
```

Rules baked into the UI, matching the contract: moves `0 rock, 1 paper,
2 scissors`; round-result clear value `0 draw, 1 player1, 2 player2`;
best-of-5 = first to 3, **draws consume a round**, 5-round cap, equal
scores after 5 rounds = drawn game (`winner == address(0)`). There is
**no Cancelled state**: `cancelGame()` moves a waiting game to Finished
with `winner == address(0)` and `player2 == address(0)`, which the UI
shows as "Room cancelled" (distinct from a draw). Round timeout is
**1 day**: in Active state after `roundDeadline`, anyone can
`claimTimeout` — the only player who moved wins by forfeit, neither
moved = draw; no timeout while AwaitingReveal (anyone can finalize).
The reveal flow reads `resultHandle` from `getGame()` (there is no
separate result-handle getter), `publicDecrypt`s it, and submits
`finalizeRound(gameId, abiEncodedClearValues, decryptionProof)`.
The UI polls `getGame` every 4s while a game is open, so opponent
moves/reveals appear without event subscriptions.

## Zama relayer SDK notes (researched 2026-12-12)

Browser flow used in `src/fhe.ts` (dynamically imported, singleton):

```ts
import { initSDK, createInstance, SepoliaConfig } from "@zama-fhe/relayer-sdk/web";
await initSDK();
const fhevm = await createInstance({ ...SepoliaConfig, network: window.ethereum });

// Encrypt a move, bound to (contract, user) so it can't be replayed:
const enc = await fhevm.createEncryptedInput(contractAddress, userAddress)
  .add8(move)            // 0 rock, 1 paper, 2 scissors
  .encrypt();
await contract.submitMove(gameId, enc.handles[0], enc.inputProof);

// Reveal: contract marks the result handle publicly decryptable, then
const result = await fhevm.publicDecrypt([resultHandle]);
// result.clearValues / result.abiEncodedClearValues / result.decryptionProof
await contract.finalizeRound(gameId, result.abiEncodedClearValues, result.decryptionProof);
```

Facts verified against the installed package + docs:

- `@zama-fhe/relayer-sdk` is **deprecated upstream** (`npm install`
  warns: "use `@zama-fhe/sdk` instead"). The new `@zama-fhe/sdk` (3.9.2)
  is token-transfer focused with a different API. This frontend pins
  **0.4.1 exactly** — the version the contract stack
  (`@fhevm/solidity` 0.11.1 + Hardhat plugin) is proven with — because
  (a) its API is exactly `initSDK` / `createInstance(SepoliaConfig)` /
  `createEncryptedInput().add8().encrypt()` / `publicDecrypt()`,
  (b) it needs no relayer proxy/API key for a static page, and (c) the
  encrypted handle + input proof are protocol-level. Do not bump past
  0.4.1 (or migrate to `@zama-fhe/sdk`) without re-testing a live round;
  migrating later means rewriting `src/fhe.ts` only. Whether the Sepolia
  relayer accepts this version can only be proven by a live Sepolia round.
- The package has **no root export**: exports are `./web`, `./node`,
  `./bundle`. Browser code must import `@zama-fhe/relayer-sdk/web`
  (older snippets importing the bare package name are stale, as is the
  pre-rename `fhevmjs` package).
- `SepoliaConfig` omits `network`; you must supply it
  (`network: window.ethereum` or an RPC URL). Sepolia chainId 11155111,
  gateway chainId 10901.
- `encrypt()` returns `{ handles: Uint8Array[], inputProof: Uint8Array }`;
  the app hex-encodes both for ethers. `add8` accepts `number | bigint`.
- `publicDecrypt(handles)` returns `{ clearValues, abiEncodedClearValues,
  decryptionProof }`. Handle **order is part of the proof** — the same
  order must go to `publicDecrypt`, the ABI encoding, and the contract's
  `FHE.checkSignatures` verification. This app decrypts a single handle.
- Public decryption is a two-step flow: on-chain the contract calls
  `FHE.makePubliclyDecryptable(handle)`; off-chain `publicDecrypt`
  returns cleartext + KMS proof; a second tx submits the proof for
  on-chain verification before scores change. There is no synchronous
  on-chain decrypt.
- Vite: the SDK is excluded from `optimizeDeps` pre-bundling and loaded
  via dynamic `import()`, so its WASM (tfhe ~4.7 MB, kms ~0.65 MB,
  gzipped ~1.3 MB / ~0.25 MB) only downloads when a player actually
  seals a move or reveals — first paint and the demo state stay light.

### Sources

- Zama SDK docs overview (new default SDK, legacy relayer SDK note,
  install): https://docs.zama.org/protocol/sdk
- Installed `@zama-fhe/relayer-sdk@0.4.1` type declarations
  (`lib/web.d.ts`): `initSDK`, `createInstance`, `SepoliaConfig`,
  `createEncryptedInput`, `add8`, `publicDecrypt` signatures above.
- Encrypted-input + public-decrypt/finalize walkthrough:
  https://www.privacyprotocol.org/docs/cipher/adapters/private-dao-adapter/proofs
- OpenZeppelin Zama FHEVM guide (relayer SDK role, Sepolia):
  https://docs.openzeppelin.com/relayer/guides/zama-fhevm-counter-guide

## Files

```
frontend/
  package.json / package-lock.json   pinned deps + scripts
  vite.config.ts                     COOP/COEP headers, SDK optimizeDeps exclusion
  tsconfig.json, index.html, .env.example, .gitignore
  src/config.ts    contract address (env), real ABI (verbatim from ../abi/SealedMove.json), state/move constants
  src/fhe.ts       relayer SDK singleton: encryptMove(), publicDecryptHandles()
  src/contract.ts  ethers provider/contract, getGame parsing, error text
  src/App.tsx      wallet connect + Sepolia switch, create/join/spectate,
                   move cards, seal & submit, cancel room, claim timeout,
                   waiting/reveal, scoreboard, game over (incl. draw/cancelled)
  src/styles.css   dark game UI, responsive
  src/main.tsx, src/vite-env.d.ts
```

## Honest limitations

- Live-proven on Sepolia 12 Dec 2026: full duel game (3–0) and full solo
  miner loop (final score 10,970) through the real relayer.
- No event subscriptions (4s polling instead) — simpler and robust for
  the sprint; fine at this scale.
- Draws consume a round (no replay); after 5 rounds the higher score
  wins and equal scores are a drawn game — the UI displays the
  contract's `winner`, including `address(0)` draws and cancelled rooms.

## Sprite assets

All scene entities are preloaded PixiJS Sprites. Masters are hand-authored
SVG in `src/game/sprites-src/`; `scripts/make-sprites.py` rasterizes them to
`public/sprites/*.png` (2x, transparent). Binary PNGs and self-hosted font
woff2 files are deployed with the site; regenerate sprites with the script
after cloning. Tap feedback is three-channel: pooled coin/glow particles +
floating text, GSAP squash/micro-shake, and pitched Web Audio SFX
(`src/game/sfx.ts`, mute toggle in the scene row).

# Sealed Miner — Confidential Mining Tycoon on the Zama Protocol

**Live demo:** https://sealed-move.vercel.app
**Miner contract (Sepolia):** `0x8Bc7c6Fd2a60e8b3027B435b1607b05D05FD321d` — [Etherscan Sepolia](https://sepolia.etherscan.io/address/0x8Bc7c6Fd2a60e8b3027B435b1607b05D05FD321d)
**Duel contract (Sepolia):** `0x2A424cdE1c4Bf6D5e3FEDcd4e5778f48953421E4` — [Etherscan Sepolia](https://sepolia.etherscan.io/address/0x2A424cdE1c4Bf6D5e3FEDcd4e5778f48953421E4)
**Repository:** https://github.com/Thabiiey411beta/sealed-move
**Pitch deck (9 slides):** [sealed-move.vercel.app/sealed-miner-pitch-deck.pdf](https://sealed-move.vercel.app/sealed-miner-pitch-deck.pdf) (source: [docs/pitch-deck-source.html](docs/pitch-deck-source.html))
**Video pitch:** _coming with the Season 5 submission_
**X post:** _coming with the Season 5 submission_

Built for the **Zama Developer Program Mainnet Season 5 — Confidential Gaming**
special bounty. Deployed to **Sepolia testnet**.

> This is an independent developer project built with the Zama Protocol. It is
> not affiliated with, endorsed by, or sponsored by Zama.

**Sealed Miner** is a proper single-player idle tycoon you can play
instantly, solo — no opponent, no waiting room, wallet optional. Build
seven production floors (Hand Pick Crew → GPU Rig Floor → ASIC Hall →
Solar Farm → Data Centre → Quantum Vault → Orbital Relay Mine), hire
managers to automate hauling, unclog the elevator/warehouse bottleneck
chain, research upgrades, complete contracts, earn while you're away, and
prestige for Sealed Shares. An animated mine scene shows miners working
each floor and the elevator hauling ore to the warehouse. The twist: your
**sealed vault** — balance, hashpower, rig purchases and lucky-vein
multiplier — lives **FHE-encrypted on-chain**. Rivals can see that you're
mining; they can never scout your strategy. **Sealed Move**, an encrypted
rock-paper-scissors duel, ships in the same frontend as a secondary mode.

---

## The problem: a tycoon race on a transparent chain is fully scoutable

Idle/tycoon games are strategy games: when to save, when to buy, which rig,
how lucky your vein is. On a public blockchain every one of those decisions
is visible the moment you make it:

- **Your balance and hashpower are public**, so rivals know exactly how far
  ahead or behind you are and can time their own purchases against yours.
- **Every purchase is public**, so a winning build order can be copied
  block-by-block by anyone watching the explorer.
- **Any luck multiplier is public**, so nobody wonders whether the leader is
  skilled or just rolled a rich vein — the mystery that makes a leaderboard
  race exciting is gone.

**Would this game break if the state were public? Yes.** The entire strategy
layer — save vs. spend, which rig, how much luck — collapses into open
information that opponents react to and copy. Confidentiality is not
decoration here; it is what keeps a tycoon race a race.

## How FHE solves it

Your mine's real state is ciphertext, computed on homomorphically:

| Data | Visibility |
|---|---|
| Coin balance (`euint64`) | **Encrypted** — only you can user-decrypt it |
| Hashpower (`euint64`) | **Encrypted** — only you can user-decrypt it |
| Lucky-vein multiplier 1x–4x (`euint8`, `FHE.randEuint8`) | **Encrypted, contract-only ACL** — not even you know it until cash-out |
| Which rig you bought (encrypted tier input) | **Encrypted** — observers can't tell the tier… |
| Whether a purchase succeeded | **Encrypted** — insufficient funds is a silent homomorphic no-op (`FHE.select`), identical-looking either way |
| That you transacted, and when | Public (transaction metadata) |
| Final cash-out score | Public, revealed once, proof-verified |

Yield is computed on-chain under encryption at claim time:

```
yield = hashpower × seconds accrued (capped at 8h) × secret vein
```

**Anti-cheat honesty:** tapping in the frontend is a local estimate for
instant fun — it never mints on-chain coins. On-chain yield derives only
from encrypted hashpower and elapsed time, so the local layer cannot be
used to fake a score. The final score is recorded only after
`FHE.checkSignatures` verifies the KMS decryption proof, so a forged
cleartext cannot fake a leaderboard entry either.

## The idle tycoon (game layer)

Researched against the genre's best (Idle Miner Tycoon, AdVenture
Capitalist, Egg Inc, Cookie Clicker) and rebuilt as a real idle game, not
a clicker:

- **7 production floors**, geometric cost growth (~1.15x), buy x1/x10/x100/Max.
- **Production chain with bottlenecks:** ore flows floor → elevator →
  warehouse → coins. The elevator and warehouse are upgradeable caps; the
  slowest link throttles income, exactly like Idle Miner's haul chain.
- **Managers** (named, one per floor) automate hauling; without one you
  collect a floor's stored ore by hand.
- **Milestone multipliers:** output doubles at 10/25/50/100/200/400 units.
- **Research tree** (12 upgrades with unlock conditions), **contracts**
  (12 goals with coin rewards), tutorial hints.
- **Offline earnings** from the automated chain (50% rate, 8h cap;
  research raises both), claimed in a "while you were away" modal.
- **Prestige:** cash out your empire for **Sealed Shares** (+3% production
  each, permanent). When a sealed mine is running on-chain, prestige
  cashes it out first and reveals its score with a KMS proof.
- **PixiJS sprite mine scene** (miners, elevator car, warehouse, truck,
  coin particles), big-number formatting (K/M/B/T/Qa/Qi), autosave,
  mobile-first layout. Fully playable with no wallet.

Pacing is simulation-verified (`frontend/scripts/simulate-pacing.mjs`,
greedy active player): first manager ~1.4 min, GPU floor ~2.9 min, ASIC
Hall ~9.4 min, prestige meaningful (40 shares) ~29 min.

## How to play the sealed layer (solo, one wallet)

1. Open the live demo and play the tycoon immediately — no wallet needed.
2. Connect a wallet on **Sepolia** with a little Sepolia test ETH for gas,
   open the **Vault** tab.
3. **Start sealed mine** — 200 starter coins, 10 hashpower, and a secret
   lucky-vein multiplier (1x–4x) rolled under FHE.
4. **Buy a GPU Rig** (150 vault coins). The tier is encrypted in your
   browser; affordability is checked on ciphertext.
5. Wait ~30 seconds, **claim yield**, then **decrypt your vault** — only
   your wallet can user-decrypt your balance and hashpower.
6. **Cash out** (or prestige from the Goals tab): only your final score
   is publicly decrypted and proof-verified on-chain.

Proven live on Sepolia with one wallet (12 Dec 2026): start → encrypted
GPU purchase → claim (vault user-decrypted: 3,410 coins / 35 hashpower) →
claim again (10,130) → cash out → final score **10,970** finalized with a
verified KMS proof. Every tx hash is in `deployments/sepolia-miner.json`.

## Duel mode: Sealed Move

The same frontend includes **Sealed Move**, best-of-5 rock-paper-scissors
where both moves are FHE-encrypted (`euint8`), the contract computes the
winner homomorphically, invalid moves lose (validated inside FHE), and only
the round result is ever decrypted — moves stay secret forever. A full game
finished 3–0 on Sepolia through the real relayer
(`deployments/sepolia.json`). On a transparent chain the second mover would
just read the first move and counter it; here, that is impossible.

## Architecture

- **Contracts:** Solidity 0.8.27, Hardhat, `@fhevm/solidity` 0.11.1,
  `@fhevm/hardhat-plugin` 0.4.2. `contracts/SealedMiner.sol` (tycoon) and
  `contracts/SealedMove.sol` (duel).
- **Frontend:** Vite + React + TypeScript + ethers 6,
  `@zama-fhe/relayer-sdk` pinned to exactly 0.4.1. The idle-tycoon engine
  is pure TypeScript (`frontend/src/game/engine.ts`: floors, managers,
  bottleneck chain, research, goals, prestige, offline earnings) with an
  PixiJS sprite mine scene with GSAP tweens (`MineScene.tsx`), Web Audio pitched SFX with combo ladder (`sfx.ts`); the encrypted vault is
  reconciled via claim / user-decrypt / cash-out with honest pending
  states. Served with COOP/COEP headers the relayer SDK's WASM requires.
- **Unity:** `unity/` holds a post-hackathon Unity port **scaffold** — C#
  scripts mirroring the game systems (economy, managers, prestige,
  offline earnings, save, FHE vault bridge interface). It is **not** a
  Unity build: no Unity was available on the build VM and license +
  WebGL module + wallet JS-bridge could not reliably ship before the
  deadline, so the same systems ship in the browser where the relayer
  SDK already works. See `unity/README.md` for the honest status and
  port plan.
- **Tests:** 14 FHEVM-mock tests (7 miner + 7 duel): yield math with secret
  vein inference, encrypted-tier buys, insufficient-funds no-op, player
  isolation, accrual cap, forged-proof rejection, all duel matchups,
  timeouts and guards.

## Running it locally

```bash
git clone https://github.com/Thabiiey411beta/sealed-move.git
cd sealed-move
npm install
npm run compile
npm test   # 14 tests, local FHEVM mock
npx hardhat run scripts/deploy-miner.js --network sepolia
npx hardhat run scripts/play-miner.js --network sepolia   # full solo loop

cd frontend
npm install
npm run dev     # http://localhost:5173
npm run build
```

Copy `frontend/.env.example` to `frontend/.env.local` to point at your own
deployments (`VITE_MINER_ADDRESS`, `VITE_CONTRACT_ADDRESS`). Deployer keys
are read from outside the repo (`~/.zama-sealed-move/`, testnet-only) and
are never committed.

## Limitations (honest list)

- **Testnet only.** Sepolia, test ETH, no real value, no wagering.
- **Latency:** FHE operations and relayer decryption take tens of seconds;
  the local idle layer exists so the game still feels instant. ACL grants
  can take a few seconds to propagate to the relayer after a transaction —
  the frontend retries user-decryption patiently.
- **Local tycoon vs. vault:** tycoon coins are the local game layer
  (saved in your browser); the encrypted vault is the sealed score layer.
  They are deliberately separate — local play can never fake an on-chain
  score, and the UI labels them as such.
- **Metadata is public:** who mines, when they transact, and final scores
  are visible. Balances, hashpower, purchases and vein luck are not.
- **Accrual cap:** yield accrues for at most 8 hours per claim.
- **Not audited.** A hackathon/bounty build, not production software.
  Contract source is not yet verified on Etherscan (no API key on hand);
  the full source is in this repo.

## Roadmap

- Confidential leaderboard seasons with ERC-7984 cUSDT prize pools.
- Encrypted prestige resets: burn your empire for a permanent secret boost.
- Rival "spy" mechanics that cost coins and reveal only a noisy range —
  information as a priced, encrypted commodity.
- More simultaneous-secret games on the duel pattern (sealed-bid duels,
  hidden-hand cards).

## Credits

Built by Newton ([@Newton_crypt](https://x.com/Newton_crypt)) in South Africa
for Zama Developer Program Season 5 (Confidential Gaming), using the
[Zama Protocol](https://www.zama.org) / FHEVM on Sepolia. Original name,
art and copy; genre inspiration only from classic idle-tycoon games.

MIT — see [LICENSE](LICENSE).

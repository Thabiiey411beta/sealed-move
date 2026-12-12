# Sealed Move — Encrypted Rock-Paper-Scissors on the Zama Protocol

**Live demo:** https://sealed-move.vercel.app
**Contract (Sepolia):** `0x2A424cdE1c4Bf6D5e3FEDcd4e5778f48953421E4` — [Etherscan Sepolia](https://sepolia.etherscan.io/address/0x2A424cdE1c4Bf6D5e3FEDcd4e5778f48953421E4)
**Repository:** https://github.com/Thabiiey411beta/sealed-move
**Video pitch:** _coming with the Season 5 submission_
**X post:** _coming with the Season 5 submission_

Built for the **Zama Developer Program Mainnet Season 5 — Confidential Gaming**
special bounty. Deployed to **Sepolia testnet**.

---

## The problem: rock-paper-scissors cannot exist on a transparent chain

Rock-paper-scissors looks trivial. On a public blockchain it is actually
impossible to play fairly in its natural form:

- **If moves are submitted in plaintext, the second mover always wins.**
  Player A's move sits in the mempool and then on-chain for everyone to see.
  Player B simply reads it and plays the counter. There is no game left —
  only a race to move second.
- **Commit–reveal patches this, but leaks and invites griefing.** The usual
  workaround is two transactions per player per round: first submit a hash of
  your move, then reveal the move later. That doubles the transactions, the
  waiting, and the gas. Worse, once the first player reveals, the second
  player already knows whether they have lost — so a losing player can simply
  refuse to reveal and stall the game forever unless the contract adds
  timeouts, deposits, and forfeit logic. And when the game does finish, every
  move is public forever: your opponent's whole strategy across a best-of-five
  series is there on the explorer for the next opponent to study.

The core issue is not the game logic. It is that **the move itself must stay
secret while the contract still computes with it.** That is exactly what
Fully Homomorphic Encryption (FHE) provides, and what a transparent chain
cannot.

## How FHE solves it

In Sealed Move, a move never exists in plaintext on-chain:

1. Each player picks rock, paper, or scissors in the frontend.
2. The move is **encrypted in the browser** as an FHEVM `euint8` ciphertext
   (with an input proof) before it is sent. What lands on Sepolia is a
   ciphertext handle, not a move.
3. The contract stores both encrypted moves and computes the round outcome
   **under encryption** — comparing the two `euint8` values homomorphically.
   At no point does the contract, the opponent, or any observer see either
   move.
4. Only the **result** (who won the round) and the running **score** are made
   publicly decryptable. The moves themselves are never decrypted — not during
   the round, not after the match, not ever.

So the game keeps the shape it has in real life: both players commit
simultaneously, in secret, and only the outcome is announced. One transaction
per player per round, no reveal phase, nothing to grief by withholding a
reveal, and no strategy history leaked to future opponents.

**Would this game break if the state were public? Yes — completely.** Public
moves mean the second mover wins every round, as described above. Confidentiality
is not decoration here; it is the mechanic that makes the game a game.

## The game

- **Format:** head-to-head duel, **best of five rounds** — first to win three
  rounds takes the match. Drawn rounds are not replayed: a draw consumes one
  of the five rounds. If nobody reaches three wins within five rounds, the
  higher score wins; equal scores mean a drawn game.
- **Rooms:** one player creates a room and shares its **game ID** (the
  on-chain room identifier, shown in the UI); the second player joins by
  entering that game ID. The creator can cancel a room while waiting for an
  opponent.
- **Each round:** both players submit one encrypted move (1-day deadline per
  round). When both moves are in, the contract resolves the round under FHE;
  only the result handle is made publicly decryptable, and anyone can submit
  the decryption proof to finalize the round and update the score.
- **End of match:** the final score and winner are public; the individual
  moves stay encrypted permanently.

## How to play

1. Open the live demo (link at the top of this README).
2. Connect a wallet on **Sepolia** with a small amount of Sepolia test ETH
   for gas. (Google Cloud Web3 faucet tested 12 Dec 2026: 0.05 Sepolia ETH claimed.)
3. **Create a room** (or **join** with the game ID from your opponent).
4. Wait for your opponent to join, then pick rock, paper, or scissors and
   confirm the transaction. Your move is encrypted before it leaves your
   browser.
5. When both moves are submitted, click **Reveal round result** — the result
   is publicly decrypted and verified on-chain, and the score updates. Repeat
   until someone reaches three round wins (or five rounds are played).

No sign-up, no deposits, no tokens at stake — this is a testnet game about
the confidentiality mechanic itself.

## Architecture

```
┌────────────────────────────┐        encrypted move (euint8 + input proof)
│  Frontend (browser)        │ ───────────────────────────────────────────┐
│  - room create / join      │                                            ▼
│  - move picker             │                          ┌──────────────────────────────┐
│  - client-side FHE         │                          │  SealedMove contract (Sepolia)│
│    encryption (relayer SDK)│                          │  - rooms & match state        │
│  - result / score display  │ ◀─────────────────────── │  - stores encrypted moves     │
└────────────────────────────┘   public decryption of    │  - FHE comparison of moves    │
                                  result + score only    │  - result/score made publicly │
                                                         │    decryptable; moves never   │
                                                         └──────────────────────────────┘
```

- **Contract:** Solidity (`contracts/SealedMove.sol`) built with Hardhat and
  `@fhevm/solidity` 0.11.1. Moves are `euint8`; the winner is computed with
  homomorphic comparison/selection; only the round result is marked for
  public decryption — move handles are never exposed or decryptable by anyone.
- **Frontend:** Vite + React + TypeScript + ethers 6, with
  `@zama-fhe/relayer-sdk` pinned to exactly 0.4.1 (the version the contract
  stack is proven with) — encrypts the move client-side, submits it, polls
  on-chain game state, and displays the publicly decrypted result.
- **Network:** Ethereum Sepolia testnet, using the Zama Protocol (FHEVM)
  deployment on Sepolia.

### What is encrypted, what is public

| Data | Visibility |
|---|---|
| Each player's move (every round) | **Encrypted forever** — never decrypted |
| That a move was submitted, and by whom | Public (transaction metadata) |
| Round result (who won the round) | Public after both moves are in |
| Running score / match winner | Public |
| Room existence, players' addresses | Public |

This split is deliberate: the minimum needed to run and verify the match is
public; the one thing that would break the game — the move — is not.

## Fairness

- **No second-mover advantage:** a submitted move is a ciphertext. Reading
  the mempool or the chain gives an opponent nothing to counter.
- **No reveal-phase griefing:** there is no move reveal. Once both encrypted
  moves are in, anyone can finalize the round from the publicly decryptable
  result, so resolution does not depend on either player cooperating further.
  If a player never submits, the round has a **1-day deadline**: after it,
  anyone can claim the timeout — the only player who moved wins by forfeit,
  and if neither moved the game is drawn.
- **No trusted referee:** the outcome is computed by the contract under FHE
  from the two encrypted inputs; neither player (nor the deployer) can see or
  alter the other's move.
- **Verifiable outcome:** the result and score are publicly decryptable, so
  anyone can confirm the announced winner matches what the contract computed,
  without learning the moves.
- **No randomness involved:** this is a pure strategy game, so there is no
  RNG to bias or verify — fairness comes from simultaneity and secrecy, which
  is precisely what FHE enforces.

## Running it locally

### Contract

```bash
git clone https://github.com/Thabiiey411beta/sealed-move.git
cd sealed-move
npm install
npm run compile   # hardhat compile
npm test          # hardhat test (local FHEVM mock)
# deploy to Sepolia (requires a funded Sepolia account in .env — never commit it)
npm run deploy:sepolia
```

### Frontend

```bash
cd sealed-move/frontend
npm install
npm run dev       # http://localhost:5173
npm run build     # production build -> dist/
```

Then open the local URL printed in the terminal, connect a Sepolia wallet,
and create or join a room. To point the frontend at a deployment, copy
`frontend/.env.example` to `frontend/.env.local` and set
`VITE_CONTRACT_ADDRESS` to the deployed contract address.

## Limitations (honest list)

- **Testnet only.** Sepolia, test ETH, no real value at stake, no wagering.
- **Latency:** FHE operations and public decryption are slower than plaintext
  EVM execution; a round resolution takes noticeably longer than a normal
  contract call. Measured 12 Dec 2026 on Sepolia: a full 3-round game (6 encrypted moves, 3 public decryptions, 3 finalizations) completed end-to-end through the real Zama relayer; each encrypted move submission and each public decryption took on the order of tens of seconds, so a round takes minutes, not seconds.
- **Metadata is public:** who played whom, when, and the score are visible.
  Only the moves are confidential.
- **Abandonment:** a round waits at most 1 day; after the deadline anyone
  can claim the timeout (sole mover wins by forfeit, neither mover = draw).
  With nothing staked, the cost of an abandoned match is only time.
- **Not audited.** This is a hackathon/bounty build, not production software.
- **Demo game on-chain:** game 0 finished 3-0 on Sepolia (see `deployments/sepolia.json` for every tx hash).

## Roadmap

- Rematch button and shareable room links.
- Optional confidential stakes using an ERC-7984 confidential token, so bet
  sizes stay as private as moves.
- Tournament brackets where strategies stay hidden across rounds.
- More simultaneous-move games on the same pattern (sealed-bid duels,
  hidden-hand card games) — anywhere "both players commit in secret" is the
  core mechanic.

## Credits

Built by Newton ([@Newton_crypt](https://x.com/Newton_crypt)) in South Africa
for Zama Developer Program Season 5 (Confidential Gaming), using the
[Zama Protocol](https://www.zama.org) / FHEVM on Sepolia.

MIT — see [LICENSE](LICENSE).

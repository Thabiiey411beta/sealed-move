# Security review — Sealed Miner Base (self-review, 24 Dec 2026, v2)

Scope: `ShardToken.sol`, `SealedMinerBase.sol`, `RigMarketplace.sol`.
Testnet target: Base Sepolia (84532). Self-review, not an external
audit. Mainnet would require a professional audit.

## Access control
- SHARD minting: only the game contract (`minter`), set by owner; hard
  cap 21M enforced in the token even if the game is compromised.
  Re-pointing the minter is the strongest owner power: a malicious owner
  could mint up to the cap. Mitigation is transparency (event) today;
  mainnet needs minter renounced/frozen or multisig + timelock.
- Marketplace hooks (`escrowRigs`, `deliverRigs`, `routeMarketplaceFee`,
  `recordMarketplaceTrade`, `creditReserve`): only the wired
  marketplace address.
- Owner powers: set marketplace, set creator treasury, lower fee,
  propose/execute fee raise (7-day timelock, 10% hard cap), set buyback
  price cap. Owner cannot seize player rigs/balances, drain the reserve
  or season pool, or pause cash-outs (no pause — deliberate).
- Season end is permissionless after `seasonEndsAt`; distribution math
  fixed in code. Reserve is only paid by the motherlode roll.

## Scarcity / emission integrity
- Reward mints are staircase-scaled by circulating supply, bounded by
  the 1,000 SHARD/day per-wallet mint cap and remaining cap room;
  near the cap rewards shrink to freed burn room instead of reverting.
- Diminishing effective hashpower (500@100%, 4,500@50%, rest@25%)
  bounds whale emission; the daily cap bounds each wallet absolutely.
  Sybil wallets each get their own cap — accepted testnet limit,
  bounded by rig costs and start-grant size, documented in
  ECOSYSTEM.md.
- Burns: rig remainder, 10% fee slice, 90% of buybacks. Burned supply
  re-opens mint room under the circulation cap by design.

## Deep Vein Reserve (motherlode)
- Feed: 1/6 of mining gross + 20% of SHARD fees + 10% of buybacks.
  Accounting variable `reservePool`; tokens held by the game contract
  alongside the season pool. Fee routing, season distribution and
  motherlode payout each move only their accounted amounts; tested
  exact (season end leaves reserve untouched).
- Roll: keccak256("motherlode", salt, blockhash(seedBlock), player,
  seasonId) % 500, salt committed before the seed block exists, so the
  player cannot grind it at commit time. After 256 blocks blockhash is
  zero and the roll becomes computable from the salt — a patient player
  could time cash-outs, but cannot change the outcome, must still meet
  the 5 SHARD gross minimum, and each attempt costs a mining run.
  Accepted and documented; mainnet should use a VRF/entropy source.
- Drain risk: no owner withdrawal path exists. Only a winning roll
  moves the pool, in full, to the winner.

## Buyback manipulation
- Fund: 50% of ETH pack fees plus voluntary top-ups. Execution is
  permissionless; executor gains nothing.
- Guards: disabled by default (price cap 0), listing must be >= 1 day
  old, unit price must be <= owner-set cap (wei per whole SHARD), fund
  must cover the full listing. A seller listing to themselves at the
  cap still only extracts at most cap price per SHARD from the fund —
  the cap is the loss bound, and it is public.
- Residual risk: owner sets the cap without an oracle; a careless cap
  overpays. Testnet default is disabled. Mainnet needs a real venue
  (DEX TWAP or auction) and a fresh review before enabling.
- Bought SHARD cannot be redirected: 90% burned in the same tx, 10%
  transferred to the game and credited to the reserve.

## Fee integrity
- One fee source (`feeBps`), read live by game and marketplace.
- SHARD split 40/30/20/10 and ETH split 50/50 tested to the wei,
  including referral share and its 50 SHARD lifetime cap.
- Rounding: burn slice absorbs integer-division remainder (at most a
  few wei per fee, in the burn's favour). Season dust rolls over.

## Reentrancy / external calls
- Token/ETH-moving entry points are `nonReentrant`; listings are
  deactivated before transfers. ETH payouts use `call` with success
  checks; a reverting seller reverts the whole trade, escrow intact.
- SHARD is a plain ERC20 (no hooks), no ERC777-style reentry surface.

## Commit-reveal vein
- Vein = 1 + keccak256("vein", salt, blockhash(seedBlock), player) % 4,
  domain-separated from the motherlode roll.
- Wrong salt reverts; losing the salt forfeits the bonus (claimYield
  first — it does not need the salt). Frontend stores salt locally and
  warns. 256-block blockhash expiry trade-off as above.

## Known limits
- Owner is a single EOA on testnet; treasury defaults to Newton's
  public main EVM address (env-overridable). Mainnet: multisig, audit,
  minter freeze, VRF, buyback venue review.
- `endSeason` iterates all season players; very large counts could
  exceed block gas. Testnet scale fine; mainnet needs claim-based
  distribution.
- No upgradeability: fixes mean redeploy and migrate, stated plainly.
- Motherlode/vein randomness is commit-reveal + blockhash, adequate
  for testnet stakes, not for real-money jackpots.

## Marketplace v2 — Drill Charges + order book (24 Dec 2026)

Scope added: `DrillCharge.sol`, `ChargeMarketplace.sol`, charge hooks
in `SealedMinerBase.sol`. Self-review, same caveats as above.

### Design choices reviewed
- Charges are a ledger, not a transferable ERC20: no public
  transfer/approve, so the 9/day sell cap and 2.5% fee cannot be
  bypassed wallet-to-wallet. Only the game mints/burns, only the
  marketplace moves escrow. Owner re-pointing game/marketplace is
  the strongest new power (event-logged); mainnet needs multisig.
- Production is activity-bound and capped 9/player/UTC day in the
  game; gross progress beyond the cap is discarded, not banked, so
  tomorrow's charges cannot be pre-farmed. Sybil wallets each get a
  cap — accepted, documented limit.
- Boost accrual settles before burning, rate snapshotted at use,
  overlap math tested exact (+50% hour, +100% finale hour, expiry).
  Boost never applies retroactively and cannot exceed +200% or 24h
  stacked, even with owner retuning.
- Order book: escrow before listing is live; effects (qty, daily
  cap, accounting) before token moves; nonReentrant on list/buy/
  sweep/cancel/buyback/top-up; SafeERC20 for the stablecoin.
  Malicious-stablecoin reentry test passes (inner call reverts,
  exactly one fill). Sweep FIFO (price, then age, then id) and
  duplicate legs validated on-chain; max-spend guard on buy/sweep.
- Daily sell cap is cumulative per seller across listings, sweeps
  and buyback sales; multi-leg same-seller sweeps cannot exceed it
  (cap updated per leg, whole tx reverts on breach).
- Fee math tested to the unit: 4 @ 1.78 USDC = 7.12 total, 0.178
  fee, 6.942 seller, 0.089 treasury, 0.089 buyback reserve.
- Buyback reserve: disabled by default (cap 0), 1-day listing age,
  price cap is the loss bound, seller paid in full, bought charges
  burned in the same tx, executor gains nothing. Same no-oracle
  caveat as the SHARD buyback.
- Stablecoin must be a standard ERC20 (USDC). Fee-on-transfer or
  rebasing tokens would break exact accounting and must not be
  wired; the address is a deploy parameter, defaulting to official
  Circle Base Sepolia USDC, and the deploy script refuses non-84532
  chains so mainnet USDC can never be wired by accident.
- Frontend: demo book is simulated and labelled; on-chain mode reads
  listings/events from the contracts. CDN failure degrades to
  instant tweens instead of breaking the page (found in headless
  verification, fixed). A pre-existing syntax error in app.js
  (unquoted log string) was also found and fixed.

### Known limits (v2)
- Single-listing buy does not scan the whole book for a cheaper ask
  (O(n) scan would be a gas DoS as listings grow); FIFO is enforced
  on sweeps and the UI sorts cheapest/oldest first. A buyer can
  deliberately overpay a single listing; max-spend guard bounds it.
- Listing array grows forever; frontend reads all listings. Fine at
  testnet scale; mainnet needs pagination/indexer.
- Charge price discovery needs real players. Empty book = no
  trades, stated in UI and docs; nothing is wash-traded or seeded.

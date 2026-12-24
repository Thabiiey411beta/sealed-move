# Sealed Miner ecosystem — Base Sepolia (tokenomics v2, 24 Dec 2026)

Newton's direction: deploy the Zama mining game on Base testnet, post
daily, whole ecosystem with retention and earning mechanics, creator
takes a portion of fees — then, same day: model the mechanics on
ore.com / $ORE tokenomics (reserves, buyback), cap the token very
scarce. This doc is v2. The token is renamed **Sealed Shard (SHARD)**
so nothing copies $ORE's name, branding or assets; only published
mechanic ideas are adapted, credited below.

## What $ORE actually does (researched 24 Dec 2026)

Verified from ore.com and independent coverage:

- Solana mining protocol by Regolith Labs (Hardhat Chad), fair-launched
  April 2024, no premine/insider allocation. Hard cap **3,000,000 ORE**
  in a frozen mint program (Dec 2025); ~527k circulating early Dec 2026.
- Mining: 1-minute rounds, SOL deployed on a 5x5 grid, one winning tile
  mints **1 ORE**, plus **0.2 ORE to the Motherlode** jackpot, which
  triggers with **1-in-500** odds per round to the winning tile.
- Emission staircase (Nov 2026): below 600k circulating, 1.2 ORE/round;
  every +100k supply cuts reward 0.05 and motherlode 0.01, floor
  0.05 + 0.01 (5% of start) at 2.4M. Cap unchanged.
- Fees: 1% admin on all deployed SOL, 10% protocol fee on losing tiles.
  Revenue buys ORE back on market: roughly **85-90% direct buyback,
  10-15% to the ORE Reserve** (protocol-owned one-sided liquidity below
  spot). Of bought-back ORE, **90% is buried (burned), 10% to stakers**.
- Refining: claiming mined ORE costs 10%, redistributed to miners who
  have not claimed yet — patient holders earn, fast sellers pay.
- Buried ORE frees room under the cap and can be re-mined: the cap is
  on circulating supply, so mining never fully stops.
- Honest criticism: emissions were still outpacing buybacks in late
  2026 audits (supply +27.7% in 12 months; ~$43M/yr emissions vs ~$36M
  buybacks at snapshot prices), and weekly revenue fell from a ~$3.2M
  peak to ~$600k. The loop only deflates while miners keep deploying
  SOL. Scarcity is real; sustainability is demand-dependent.

Sources: https://oRe.com/learn/how-mining-works ·
https://ore.com/changelog · https://solanacompass.com/projects/ore ·
https://blockworks.com/insights/ore-dashboard-primer ·
https://solanaguides.com/solana-ore-mining-guide ·
https://staging.8blocks.io/audits/ore-tokenomics-audit

## Borrowed vs changed

| $ORE mechanic | Sealed Miner v2 |
|---|---|
| 3M hard cap, frozen mint | **21M SHARD hard cap** in token contract; mint only via game |
| Cap on circulation, buried re-mined | Same: burns free cap room, emission continues at bounded float |
| Emission staircase by supply | Same shape: -10pp reward multiplier per 2.1M supply, 5% floor |
| Motherlode 0.2 of 1.2 minted (1/6), 1-in-500 | **Deep Vein Reserve**: 1/6 of mining gross diverted, 1-in-500 per qualifying cash-out wins whole pool |
| Fees fund buyback; 90% buried, 10% stakers | ETH pack fees 50% to buyback fund; bought SHARD **90% burned, 10% to Reserve** (season pool plays the staker-reward role) |
| Reserve = protocol-owned liquidity below spot | Reserve = jackpot pool here; buyback price cap plays the below-spot guard role (no DEX/oracle on testnet) |
| 10% refining fee to patient miners | Folded into the 1/6 reserve cut; no separate refining layer |
| Admin fee 1% to team | Creator fee 2.5% total, split 40/30/20/10 (below), 10% hard cap, timelock to raise |
| No premine | Same: 20 SHARD start grant is the only free mint, once per wallet |

## Supply and emission

- **Cap: 21,000,000 SHARD.** 47.6x scarcer than v1's 1B placeholder.
  Economy rescaled /10 so numbers stay playable: start grant 20, rigs
  15/75/400/2,000, yield = effectiveHashpower x seconds / 10,000
  (base HP 10 = 3.6/hr, 28.8 gross per 8h accrual cap), streak
  0.5/day to 15 cap, quests 1 each.
- **Emission staircase** (multiplier on every reward mint):

  | Circulating supply | Reward multiplier |
  |---|---|
  | 0 - 2.1M | 100% |
  | 2.1M - 4.2M | 90% |
  | 4.2M - 6.3M | 80% |
  | 6.3M - 8.4M | 70% |
  | 8.4M - 10.5M | 60% |
  | 10.5M - 12.6M | 50% |
  | 12.6M - 14.7M | 40% |
  | 14.7M - 16.8M | 30% |
  | 16.8M - 18.9M | 20% |
  | 18.9M - 21M | 10%, then 5% floor at the cap |

  Early miners earn more per hour than late miners at equal hashpower.
  That is explicit, published in code, and the price of scarcity.
- **Anti-whale:** effective hashpower tiers (500 HP at 100%, next 4,500
  at 50%, above 5,000 at 25%) and a **1,000 SHARD/day mint cap per
  wallet** across all reward sources. Sybils can split wallets; the cap
  bounds each identity and rig costs bound the rest (see anti-sybil).
- **Endgame:** at the cap, reward mints shrink to whatever burns freed
  up. The game becomes redistribution (marketplace, seasons, reserve)
  plus recycled emission. It does not inflate past 21M, ever.

### Emission vs burn scenarios (illustrative, assumptions stated)

Gross mint assumes average 150 SHARD/day per active player (a GPU-tier
player claiming daily, plus streak/quests, before staircase cuts).
Burns assume 30% of mined SHARD is spent on rigs (97.5% of rig cost
burned) plus fee burn slice; buyback burn excluded (price-dependent).

| Active players | Gross mint/day | Est. burn/day | Net/day | Time to 10.5M (50% cap) |
|---|---|---|---|---|
| 100 | 15,000 | ~4,500 | ~10,500 | ~2.7 years |
| 1,000 | 150,000 | ~45,000 | ~105,000 | ~100 days |
| 10,000 | 1,500,000 | ~450,000 | ~1,050,000 | ~10 days, then staircase + cap bind hard |

Honest read: at small scale the cap is a multi-year horizon; at viral
scale scarcity binds in weeks and rewards collapse toward the 5% floor
plus recycled burns. That is the $ORE lesson applied — the staircase
slows dilution, it does not repeal arithmetic. If testnet shows real
demand, emission tuning is a mainnet-decision item, not a silent change.

## Deep Vein Reserve (motherlode)

```
mining gross (claim / cash-out, staircase-scaled, daily-capped)
   ├─ 5/6 ──► player
   └─ 1/6 ──► Deep Vein Reserve pool
fee reserve slice (20% of every SHARD fee) ──► Reserve
buyback 10% slice ──► Reserve
cash-out with gross >= 5 SHARD: 1-in-500 roll (salt + future blockhash)
   └─ win ──► whole Reserve to that player, pool resets to zero
```

Expected value per qualifying cash-out = pool / 500, transparent in
code (`MOTHERLODE_ODDS`, `reservePool`). The pool rolls across seasons
until won; season end never touches it. Roll derives from the committed
salt plus a future blockhash, so it cannot be ground at commit time.

## Creator fee and buyback

Creator fee **2.5%** default on rig purchases, marketplace rig trades,
cash-outs and SHARD-pack sales. Hard cap 10% in code; lowering is
instant, raising needs a 7-day timelock. Unchanged from v1 — the split
changed:

```
SHARD fee ─┬─ 40% creator treasury (referral: 20% of this slice, capped)
           ├─ 30% season rewards pool (top 10, 30/20/15/10/8/6/5/3/2/1)
           ├─ 20% Deep Vein Reserve
           └─ 10% burned
ETH pack fee ─┬─ 50% creator treasury
              └─ 50% buyback fund (held in marketplace)
buyback execution (anyone, listing >= 1 day old, unit price <= cap):
   fund buys listed SHARD pack ─┬─ 90% burned
                                └─ 10% Deep Vein Reserve
rig purchase remainder (97.5% of cost) ──► burned (main sink)
```

Buyback guards: owner-set max price in wei per whole SHARD (0 =
disabled, the deploy default), 1-day minimum listing age, fund must
cover the full listing, executor gains nothing. No oracle exists on
testnet, so the cap is a transparent parameter, not a market claim.
Mainnet would need a real liquidity venue and a fresh manipulation
review before enabling.

Deflation honesty: the rig-burn sink does the heavy lifting. Buyback
burn at illustrative scale — $10k/month pack volume makes a $125/month
buyback fund; at a hypothetical $0.01/SHARD that burns ~11,250
SHARD/month (0.054% of cap); at $0.10/SHARD, ~1,125/month (0.005%).
Buyback is a signal and a floor bid, not the deflation engine.

## Creator revenue (illustrative mainnet math, not a promise)

**On Base Sepolia, creator income is $0.** Test assets, no value.

Creator net = 1.0% of SHARD-fee volume (40% of 2.5%, minus referrals)
+ 1.25% of ETH pack volume (50% of 2.5%):

| Monthly volume (SHARD fees + packs) | Creator | Season pool | Reserve (fees) | Burned (fee slice) |
|---|---|---|---|---|
| $1,000 | ~$11 | $7.50 | $5 | $2.50 |
| $10,000 | ~$113 | $75 | $50 | $25 |
| $100,000 | ~$1,125 | $750 | $500 | $250 |
| $1,000,000 | ~$11,250 | $7,500 | $5,000 | $2,500 |

Volume means rig purchases + marketplace trades + cash-out gross, in
whatever SHARD is worth if it ever trades. Most idle games never reach
the bottom rows; daily posting on testnet exists to find out cheaply.

## Retention loops (unchanged from v1, rescaled rewards)

Daily streaks (0.5/day to 15 cap, reset on miss), daily quests
(1 SHARD x4), 30-day seasons (top 10 split 30% fee pool), prestige
shares (1 per 100 SHARD score, +2 base HP each), referrals (20% of
creator slice, 50 SHARD lifetime cap per invitee), marketplace,
Deep Vein Reserve jackpot, lucky vein 1x-4x sealed until cash-out.

## Anti-bot / anti-sybil stance

On-chain identity is cheap; the design caps sybil value instead of
pretending to stop it: 20 SHARD start grant, rig costs in real in-game
time, 1,000/day mint cap per wallet, diminishing hashpower, referral
cap paid from the creator slice (farming referrals costs more in fees
than it pays), motherlode minimum gross, season scores built over
time. No KYC, no identity claims. Mainnet needs a fresh review.


## Marketplace v2 — Drill Charges (24 Dec 2026)

Modelled on the Yield Fields in-game marketplace (Robinhood Chain,
verified from X 24 Dec 2026: consumable Fertilizer, free listing,
95/5 seller/treasury, order-book UI, 9 sellable/day, launched into a
leaderboard finale). Adapted, original item and code:

- **Item:** Drill Charge. Produced only from activity — 1 per 10
  SHARD adjusted mining gross (claim/cash-out, fractional progress
  carries), +1 daily check-in, +1 per quest claim — hard cap **9
  produced per player per UTC day**. Not mintable by players, never
  mints SHARD, 21M cap untouched.
- **Sink:** burn 1 charge = +50% yield accrual for 1 hour (stacks to
  24h ahead); charges burned in the final 3 days of a season give
  +100%, so demand peaks into the season finale like Yield Fields'
  leaderboard timing. Owner may retune both rates, hard cap +200%.
- **Order book:** priced per charge in USDC (configurable stablecoin,
  official Base Sepolia USDC by default). List free, escrowed,
  partial fills, sweep fills cheapest/oldest first with FIFO ordering
  validated on-chain and a max-spend guard, **max 9 sold per seller
  per UTC day**, self-trade blocked, cancel returns escrow.
- **Fee:** 2.5% (game feeBps, 10% hard cap) split 50% creator
  treasury / 50% buyback reserve. Reserve buys listed charges at or
  below an owner-set cap (listings 1+ day old) and burns them.
- **No bypass:** charges have no public transfer; every move passes
  the marketplace, so cap and fee always apply. Per-address caps
  only — sybils get a cap each, bounded by mining time and rig costs;
  that limit is stated, not solved.

Economics in plain numbers (illustrative price only, not a promise):
at a hypothetical $1.78/charge, a grinder producing and selling the
9/day cap grosses $16.02/day, keeps $15.62 after the 2.5% fee, and
the creator side takes $0.40/day from that seller ($0.20 treasury,
$0.20 buyback reserve). A whale burning 9 charges in the finale buys
9 hours at double yield. On Base Sepolia all of this is test USDC:
real earnings $0, and without players the book is empty — no fake
volume is seeded on-chain; the frontend demo book is labelled
simulated.

## Mainnet decision checklist (Newton only, future)

Nothing here authorises mainnet. Before any mainnet deploy Newton
decides: legal (token classification in South Africa, gambling/lottery
analysis of vein + motherlode, tax, terms), token (liquidity seeding
with real money, venue, treasury multisig, buyback cap policy),
security (external audit, bug bounty, owner keys), economy (re-tune
emission/sinks with testnet data, anti-sybil upgrade), operations
(hosting, RPC, support, content owner). Until answered, Sealed Miner
stays a testnet game with test assets and no earnings promises.

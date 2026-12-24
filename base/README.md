# Sealed Miner — Base Sepolia ecosystem

Idle mining tycoon ported from the Zama FHE original to Base Sepolia
(FHEVM does not run on Base; the lucky vein stays hidden via
commit-reveal). Tokenomics v2 modelled on $ORE's published mechanics,
adapted with original branding: **Sealed Shard (SHARD), 21,000,000 hard
cap**, emission staircase, Deep Vein Reserve motherlode (1/6 of mining
rewards, 1-in-500 cash-out jackpot), fee-funded buyback (90% burned,
10% reserve), rig shop, peer-to-peer marketplace, Drill Charge order book
(Marketplace v2, below), daily streaks and
quests, 30-day seasons, referrals, transparent 2.5% creator fee split
40% creator / 30% season pool / 20% reserve / 10% burn.

**Testnet only.** SHARD and test ETH have no real-money value. Nothing
here promises earnings. See ECOSYSTEM.md for tokenomics, sources and
the mainnet decision checklist, SECURITY.md for the self-review.

## Run
```sh
npm install
npm test            # 32 tests: scarcity cap, staircase, reserve,
                    # buyback guards, fees exact to the wei, caps,
                    # marketplace, commit-reveal, access control
npm run compile
```
Frontend: serve `frontend/` statically (Vercel-ready). Demo mode runs
without a wallet and is labelled; fill `frontend/config.js` after deploy.

## Deploy (Base Sepolia, chain 84532)
Deployer wallet needs Base Sepolia ETH for gas (about 0.01 test ETH).
Key lives in a mode-600 file outside the repo:
```sh
DEPLOYER_KEY_FILE=~/.sealed-miner-base/deployer.key npm run deploy:base-sepolia
```
Writes `deployments.json` with contract addresses. Buyback starts
disabled (price cap 0); owner enables it via `setMaxBuybackPrice`.
Verify on Basescan Sepolia with the flattened sources if the API key
route is available. The deploy script refuses any chain except Base
Sepolia (84532) and wires all five contracts. Stablecoin defaults to
official Circle USDC on Base Sepolia
(0x036CbD53842c5426634e7929541eC2318f3dCF7e, 6 decimals, per
https://developers.circle.com/stablecoins/usdc-contract-addresses);
override with STABLECOIN_ADDRESS. Test USDC: https://faucet.circle.com.
After deploy, copy the addresses from deployments.json into
frontend/config.js. Charge buyback starts disabled (cap 0); owner
enables via setMaxBuybackPrice on ChargeMarketplace.

## Marketplace v2 — Drill Charges (24 Dec 2026)
Consumable grind item modelled on the Yield Fields in-game
marketplace pattern. Earn Drill Charges from mining (1 per 10 SHARD
adjusted gross on claim/cash-out, +1 check-in, +1 per quest claim;
hard cap 9 produced per player per UTC day). Burn a charge for +50%
yield accrual for 1 hour (+100% in the final 3 days of a season;
owner-retunable within a +200% hard cap). Trade charges on the
in-game order book priced in USDC: list free, escrowed listings,
partial fills, cheapest/oldest fills first (FIFO sweep validated
on-chain), max 9 sold per seller per UTC day, 2.5% creator fee split
50% creator treasury / 50% buyback reserve that buys and burns
charges. Charges are not freely transferable — every move passes the
marketplace, so the sell cap and fee cannot be bypassed. Grinders
earn, competitors buy, the burn is the sink; SHARD's 21M cap is
untouched. Testnet honesty: test USDC has no value, an empty book
means no trades, and no volume is faked. Demo mode shows a labelled
simulated book.

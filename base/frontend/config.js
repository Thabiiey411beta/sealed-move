// Deployed on Base Sepolia 2026-12-24 (scripts/deploy.js, deployments.json).
// stablecoin: official Circle USDC on Base Sepolia
// (0x036CbD53842c5426634e7929541eC2318f3dCF7e, 6 decimals) per
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// Test USDC from https://faucet.circle.com — no real-money value.
window.SEALED_MINER_CONFIG = {
  chainId: 84532,
  rpc: "https://sepolia.base.org",
  shard: "0x4fACD2ED472690AeC449747d42913CD40d975384",
  game: "0x041Ebb8f59646f0f47178F0EC1Ea2716E6f91773",
  marketplace: "0xbDd7Fe9686bAfbA73FC62D454b315AD9973dB0fF",
  charge: "0x1Dd7A0Fa10B62F5a3b63DeA05CD8Bf35a749F073",
  chargeMarketplace: "0x796aD857932D66cC3162E2C58Bf76a5dadd8950a",
  stablecoin: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  stableDecimals: 6,
};

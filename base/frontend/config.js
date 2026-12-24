// Fill after Base Sepolia deployment (scripts/deploy.js writes deployments.json).
// Empty addresses = demo/simulation mode, clearly labelled in the UI.
// stablecoin default: official Circle USDC on Base Sepolia
// (0x036CbD53842c5426634e7929541eC2318f3dCF7e, 6 decimals) per
// https://developers.circle.com/stablecoins/usdc-contract-addresses
// Test USDC from https://faucet.circle.com — no real-money value.
window.SEALED_MINER_CONFIG = {
  chainId: 84532,
  rpc: "https://sepolia.base.org",
  shard: "",
  game: "",
  marketplace: "",
  charge: "",
  chargeMarketplace: "",
  stablecoin: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  stableDecimals: 6,
};

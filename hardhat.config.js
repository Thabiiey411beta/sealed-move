require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("@fhevm/hardhat-plugin");
const fs = require("fs");
const os = require("os");
const path = require("path");

// Testnet-only deployer key lives OUTSIDE the repo (never committed):
//   ~/.zama-sealed-move/deployer.key  (mode 600, generated fresh for Sepolia)
// Optional second testnet wallet for the demo round:
//   ~/.zama-sealed-move/player2.key
// Override locations with SEALED_MOVE_DEPLOYER_KEY_FILE / _PLAYER2_KEY_FILE.
function readKey(file) {
  try {
    const k = fs.readFileSync(file, "utf8").trim();
    return k ? (k.startsWith("0x") ? k : "0x" + k) : null;
  } catch {
    return null;
  }
}
const deployerKey = readKey(
  process.env.SEALED_MOVE_DEPLOYER_KEY_FILE ||
    path.join(os.homedir(), ".zama-sealed-move", "deployer.key"),
);
const player2Key = readKey(
  process.env.SEALED_MOVE_PLAYER2_KEY_FILE ||
    path.join(os.homedir(), ".zama-sealed-move", "player2.key"),
);
const sepoliaAccounts = [deployerKey, player2Key].filter(Boolean);

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.27",
    settings: {
      optimizer: { enabled: true, runs: 800 },
      evmVersion: "cancun",
    },
  },
  networks: {
    hardhat: { chainId: 31337 },
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
      chainId: 11155111,
      accounts: sepoliaAccounts,
    },
  },
  mocha: { timeout: 120000 },
};

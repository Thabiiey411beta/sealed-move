// Deploy SealedMiner to Sepolia.
// Run: npx hardhat run scripts/deploy-miner.js --network sepolia
// Deployer key: ~/.zama-sealed-move/deployer.key (testnet-only, mode 600).
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer account configured");
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network: ${network.name}  Deployer: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH`);
  if (balance === 0n) throw new Error("Deployer has 0 Sepolia ETH");

  const contract = await (await ethers.getContractFactory("SealedMiner")).deploy();
  const receipt = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();
  console.log(`SealedMiner deployed: ${address}`);
  console.log(`Deploy tx: ${receipt.hash}  block: ${receipt.blockNumber}  gasUsed: ${receipt.gasUsed}`);

  const file = path.join(__dirname, "..", "deployments", "sepolia-miner.json");
  fs.writeFileSync(file, JSON.stringify({
    network: network.name,
    contract: "SealedMiner",
    address,
    deployTx: receipt.hash,
    deployer: deployer.address,
    block: receipt.blockNumber,
    etherscan: `https://sepolia.etherscan.io/address/${address}`,
  }, null, 2) + "\n");
  console.log(`Wrote ${file}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

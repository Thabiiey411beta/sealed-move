// Deploy SealedMove to Sepolia. Run: npm run deploy:sepolia
// Deployer key: ~/.zama-sealed-move/deployer.key (testnet-only, mode 600).
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer account: put a testnet key in ~/.zama-sealed-move/deployer.key");
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network: ${network.name} (chainId ${(await ethers.provider.getNetwork()).chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(balance)} ETH`);
  if (balance === 0n) {
    throw new Error(
      `Deployer has 0 Sepolia ETH. Fund ${deployer.address} from a Sepolia faucet ` +
        `(~0.05 ETH covers deploy + a full demo game), then re-run.`,
    );
  }
  const factory = await ethers.getContractFactory("SealedMove");
  const contract = await factory.deploy();
  const receipt = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();
  console.log(`SealedMove deployed: ${address}`);
  console.log(`Deploy tx: ${receipt.hash}  gasUsed: ${receipt.gasUsed}`);

  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${network.name}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify(
      { network: network.name, address, deployTx: receipt.hash, deployer: deployer.address, block: receipt.blockNumber },
      null,
      2,
    ) + "\n",
  );
  console.log(`Wrote ${file}`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});

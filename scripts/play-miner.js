// Play the FULL solo SealedMiner loop on Sepolia with ONE wallet:
// start -> buy GPU rig (encrypted tier) -> wait -> claim yield ->
// user-decrypt own vault -> cash out -> publicDecrypt score ->
// finalize with KMS proof. No second player needed.
// Run: npx hardhat run scripts/play-miner.js --network sepolia
// Env: SEALED_MINER_ADDRESS override; WAIT_SECONDS (default 20).
const fs = require("fs");
const path = require("path");
const { ethers, fhevm } = require("hardhat");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// ACL grants can take a few seconds to propagate to the relayer after a tx.
async function withRetry(label, fn, tries = 8) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= tries) throw e;
      console.log(`${label} not ready (${e.message.slice(0, 80)}...), retry ${i}/${tries} in 5s`);
      await sleep(5000);
    }
  }
}

async function main() {
  await fhevm.initializeCLIApi();
  const [p1] = await ethers.getSigners();
  const address =
    process.env.SEALED_MINER_ADDRESS ||
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "sepolia-miner.json"), "utf8")).address;
  const contract = await ethers.getContractAt("SealedMiner", address);
  const waitSeconds = Number(process.env.WAIT_SECONDS || 20);
  console.log(`SealedMiner ${address}\nPlayer ${p1.address}`);
  console.log(`Balance: ${ethers.formatEther(await ethers.provider.getBalance(p1.address))} ETH`);
  const record = { player: p1.address, address };

  let m = await contract.getMiner(p1.address);
  console.log(`Initial state=${m.state} (0 NotStarted, 1 Mining, 2 AwaitingCashOut, 3 CashedOut)`);
  if (Number(m.state) === 2) throw new Error("Awaiting cash-out finalize; finalize first, then re-run");
  if (Number(m.state) !== 1) {
    const tx = await contract.connect(p1).startMining();
    console.log(`startMining tx ${tx.hash}`);
    await tx.wait();
    record.startTx = tx.hash;
  } else {
    console.log("Already mining; continuing existing mine");
  }

  // Buy GPU rig (tier 0, 150 coins) with an ENCRYPTED tier.
  if (process.env.SKIP_BUY === "1") console.log("SKIP_BUY=1: skipping rig purchase");
  const enc = await fhevm.createEncryptedInput(address, p1.address).add8(0).encrypt();
  let tx;
  if (process.env.SKIP_BUY !== "1") {
    tx = await contract.connect(p1).buyRig(enc.handles[0], enc.inputProof);
    console.log(`buyRig(encrypted tier) tx ${tx.hash}`);
    await tx.wait();
    record.buyRigTx = tx.hash;
  }

  console.log(`Mining for ${waitSeconds}s (hashpower x time x secret vein accrues)...`);
  await sleep(waitSeconds * 1000);

  tx = await contract.connect(p1).claimYield();
  console.log(`claimYield tx ${tx.hash}`);
  await tx.wait();
  record.claimTx = tx.hash;

  // Player user-decrypts ONLY their own vault through the relayer.
  m = await contract.getMiner(p1.address);
  const bal = await withRetry("balance userDecrypt", () => fhevm.userDecryptEuint(5, m.balanceHandle, address, p1));
  const hash = await withRetry("hashpower userDecrypt", () => fhevm.userDecryptEuint(5, m.hashpowerHandle, address, p1));
  console.log(`Own vault (user-decrypted): balance=${bal} coins, hashpower=${hash}`);
  record.vaultAfterClaim = { balance: bal.toString(), hashpower: hash.toString() };

  tx = await contract.connect(p1).cashOut();
  console.log(`cashOut tx ${tx.hash}`);
  await tx.wait();
  record.cashOutTx = tx.hash;

  m = await contract.getMiner(p1.address);
  console.log(`State=${m.state} scoreHandle=${m.scoreHandle}`);
  const dec = await withRetry("score publicDecrypt", () => fhevm.publicDecrypt([m.scoreHandle]));
  const score = dec.clearValues[m.scoreHandle];
  console.log(`Publicly decrypted final score: ${score}`);
  record.finalScore = score.toString();

  tx = await contract.connect(p1).finalizeCashOut(p1.address, dec.abiEncodedClearValues, dec.decryptionProof);
  console.log(`finalizeCashOut tx ${tx.hash}`);
  await tx.wait();
  record.finalizeTx = tx.hash;

  m = await contract.getMiner(p1.address);
  console.log(`FINAL state=${m.state} (3=CashedOut) finalScore=${m.finalScore}`);
  console.log(`ETH after: ${ethers.formatEther(await ethers.provider.getBalance(p1.address))}`);
  record.ethAfter = ethers.formatEther(await ethers.provider.getBalance(p1.address));

  const file = path.join(__dirname, "..", "deployments", "sepolia-miner.json");
  const dep = JSON.parse(fs.readFileSync(file, "utf8"));
  dep.demoRun = record;
  fs.writeFileSync(file, JSON.stringify(dep, null, 2) + "\n");
  console.log(`Recorded demo run in ${file}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

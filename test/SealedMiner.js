const { expect } = require("chai");
const { ethers, fhevm } = require("hardhat");

const EUINT64 = 5; // FhevmType.euint64
// State enum: 0 NotStarted, 1 Mining, 2 AwaitingCashOut, 3 CashedOut

describe("SealedMiner (FHEVM mock)", function () {
  let contract, addr, signers;

  before(async function () {
    signers = await ethers.getSigners();
    contract = await (await ethers.getContractFactory("SealedMiner")).deploy();
    await contract.waitForDeployment();
    addr = await contract.getAddress();
    console.log("    SealedMiner deployed (mock):", addr, "isMock:", fhevm.isMock);
  });

  async function setNextTs(ts) {
    await ethers.provider.send("evm_setNextBlockTimestamp", [ts]);
  }
  async function now() {
    return Number((await ethers.provider.getBlock("latest")).timestamp);
  }
  // User-decrypt a player's own vault handle (ACL: player only).
  async function vault(player) {
    const m = await contract.getMiner(player.address);
    const balance = await fhevm.userDecryptEuint(EUINT64, m.balanceHandle, addr, player);
    const hashpower = await fhevm.userDecryptEuint(EUINT64, m.hashpowerHandle, addr, player);
    return { state: Number(m.state), balance, hashpower, finalScore: m.finalScore, raw: m };
  }
  async function buy(player, tier) {
    const enc = await fhevm.createEncryptedInput(addr, player.address).add8(tier).encrypt();
    return contract.connect(player).buyRig(enc.handles[0], enc.inputProof);
  }

  it("start: encrypted vault = 200 coins / 10 hashpower, owner-only decrypt", async function () {
    const alice = signers[1];
    await (await contract.connect(alice).startMining()).wait();
    const v = await vault(alice);
    expect(v.state).to.equal(1);
    expect(v.balance).to.equal(200n);
    expect(v.hashpower).to.equal(10n);
    await expect(contract.connect(alice).startMining())
      .to.be.revertedWithCustomError(contract, "AlreadyMining");
    // Bob cannot user-decrypt Alice's balance handle.
    const m = await contract.getMiner(alice.address);
    await expect(fhevm.userDecryptEuint(EUINT64, m.balanceHandle, addr, signers[2])).to.be.rejected;
  });

  it("claimYield: hashpower x elapsed x secret vein (1-4x), consistent per miner", async function () {
    const bob = signers[2];
    const t0 = (await now()) + 10;
    await setNextTs(t0);
    await (await contract.connect(bob).startMining()).wait();
    await setNextTs(t0 + 100);
    await (await contract.connect(bob).claimYield()).wait();
    const v1 = await vault(bob);
    // 200 + 10 hash * 100s * vein, vein in {1,2,3,4}
    expect([1200n, 2200n, 3200n, 4200n]).to.include(v1.balance);
    const vein = (v1.balance - 200n) / 1000n;
    expect(vein).to.be.gte(1n).and.lte(4n);
    // Second identical window adds the identical amount (same secret vein).
    await setNextTs(t0 + 200);
    await (await contract.connect(bob).claimYield()).wait();
    const v2 = await vault(bob);
    expect(v2.balance).to.equal(v1.balance + 1000n * vein);
    console.log(`    inferred vein for test miner: ${vein}x (never exposed on-chain)`);
  });

  it("buyRig: encrypted tier, success deducts + boosts; insufficient/invalid = silent no-op", async function () {
    const carol = signers[3];
    await (await contract.connect(carol).startMining()).wait();
    // GPU Rig: 150 coins, +25 hashpower. 200 -> 50, 10 -> 35.
    await (await buy(carol, 0)).wait();
    let v = await vault(carol);
    expect(v.balance).to.equal(50n);
    expect(v.hashpower).to.equal(35n);
    // Quantum Array costs 20000: cannot afford -> NO change, NO revert, NO leak.
    await (await buy(carol, 3)).wait();
    v = await vault(carol);
    expect(v.balance).to.equal(50n);
    expect(v.hashpower).to.equal(35n);
    // Invalid tier 9 prices itself out -> also a no-op.
    await (await buy(carol, 9)).wait();
    v = await vault(carol);
    expect(v.balance).to.equal(50n);
    expect(v.hashpower).to.equal(35n);
  });

  it("yield after rig purchase uses boosted hashpower; ASIC becomes affordable", async function () {
    const dave = signers[4];
    const t0 = (await now()) + 10;
    await setNextTs(t0);
    await (await contract.connect(dave).startMining()).wait();
    await setNextTs(t0 + 1);
    await (await buy(dave, 0)).wait(); // 50 coins, 35 hash
    await setNextTs(t0 + 101);
    await (await contract.connect(dave).claimYield()).wait();
    const v = await vault(dave);
    // 50 + 35 * 100 * vein(1..4) = 3550..14050, always >= ASIC cost 750.
    expect(v.balance).to.be.gte(3550n);
    await (await buy(dave, 1)).wait(); // ASIC: -750, +150 hash
    const v2 = await vault(dave);
    expect(v2.balance).to.equal(v.balance - 750n);
    expect(v2.hashpower).to.equal(185n);
  });

  it("cashOut: only score revealed, forged proof rejected, third-party finalize, restart", async function () {
    const erin = signers[5];
    const t0 = (await now()) + 10;
    await setNextTs(t0);
    await (await contract.connect(erin).startMining()).wait();
    await setNextTs(t0 + 60);
    await (await contract.connect(erin).cashOut()).wait(); // accrues 60s first
    const m = await contract.getMiner(erin.address);
    expect(Number(m.state)).to.equal(2); // AwaitingCashOut
    const dec = await fhevm.publicDecrypt([m.scoreHandle]);
    const score = dec.clearValues[m.scoreHandle];
    // 200 + 10*60*vein = 800..2600
    expect([800n, 1400n, 2000n, 2600n]).to.include(BigInt(score));
    // Forged cleartext with the real proof -> revert. Empty proof -> revert.
    const forged = ethers.AbiCoder.defaultAbiCoder().encode(["uint64"], [999999n]);
    await expect(contract.finalizeCashOut(erin.address, forged, dec.decryptionProof)).to.be.reverted;
    await expect(contract.finalizeCashOut(erin.address, dec.abiEncodedClearValues, "0x")).to.be.reverted;
    // Anyone may finalize with the honest proof.
    await (await contract.connect(signers[9]).finalizeCashOut(
      erin.address, dec.abiEncodedClearValues, dec.decryptionProof,
    )).wait();
    const done = await contract.getMiner(erin.address);
    expect(Number(done.state)).to.equal(3); // CashedOut
    expect(done.finalScore).to.equal(BigInt(score));
    // Restart rolls a fresh mine.
    await (await contract.connect(erin).startMining()).wait();
    const v = await vault(erin);
    expect(v.balance).to.equal(200n);
    expect(v.hashpower).to.equal(10n);
  });

  it("isolation: one miner's actions never touch another's vault", async function () {
    const frank = signers[6];
    const grace = signers[7];
    await (await contract.connect(frank).startMining()).wait();
    await (await contract.connect(grace).startMining()).wait();
    await (await buy(frank, 0)).wait();
    const t = (await now()) + 500;
    await setNextTs(t);
    await (await contract.connect(frank).claimYield()).wait();
    const g = await vault(grace);
    expect(g.balance).to.equal(200n); // untouched: no claim, no buy
    expect(g.hashpower).to.equal(10n);
    const f = await vault(frank);
    expect(f.hashpower).to.equal(35n);
    expect(f.balance).to.be.gt(50n);
    // Grace cannot finalize Frank (not awaiting cash-out) nor read his vault.
    await expect(contract.connect(grace).finalizeCashOut(frank.address, "0x", "0x"))
      .to.be.revertedWithCustomError(contract, "WrongState");
    const fm = await contract.getMiner(frank.address);
    await expect(fhevm.userDecryptEuint(EUINT64, fm.balanceHandle, addr, grace)).to.be.rejected;
  });

  it("guards: actions before start revert; accrual is capped at 8h", async function () {
    const heidi = signers[8];
    await expect(contract.connect(heidi).claimYield())
      .to.be.revertedWithCustomError(contract, "NotMining");
    const enc = await fhevm.createEncryptedInput(addr, heidi.address).add8(0).encrypt();
    await expect(contract.connect(heidi).buyRig(enc.handles[0], enc.inputProof))
      .to.be.revertedWithCustomError(contract, "NotMining");
    await expect(contract.connect(heidi).cashOut())
      .to.be.revertedWithCustomError(contract, "NotMining");

    const t0 = (await now()) + 10;
    await setNextTs(t0);
    await (await contract.connect(heidi).startMining()).wait();
    await setNextTs(t0 + 30 * 24 * 3600); // 30 days later
    await (await contract.connect(heidi).claimYield()).wait();
    const v = await vault(heidi);
    // Capped: 200 + 10 * 28800 * vein(1..4), NOT 30 days of yield.
    expect([288200n, 576200n, 864200n, 1152200n]).to.include(v.balance);
  });
});

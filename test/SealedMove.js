const { expect } = require("chai");
const { ethers, fhevm } = require("hardhat");

const ROCK = 0, PAPER = 1, SCISSORS = 2;
// State enum: 0 WaitingForOpponent, 1 Active, 2 AwaitingReveal, 3 Finished

describe("SealedMove (FHEVM mock)", function () {
  let contract, addr, alice, bob, carol;

  before(async function () {
    [alice, bob, carol] = await ethers.getSigners();
    contract = await (await ethers.getContractFactory("SealedMove")).deploy();
    await contract.waitForDeployment();
    addr = await contract.getAddress();
    console.log("    SealedMove deployed (mock):", addr, "isMock:", fhevm.isMock);
  });

  async function newGame() {
    const id = await contract.nextGameId();
    await (await contract.connect(alice).createGame()).wait();
    await (await contract.connect(bob).joinGame(id)).wait();
    return id;
  }

  async function submit(id, player, move) {
    const enc = await fhevm.createEncryptedInput(addr, player.address).add8(move).encrypt();
    return contract.connect(player).submitMove(id, enc.handles[0], enc.inputProof);
  }

  // Both moves in -> publicly decrypt ONLY the result handle -> finalize
  // with the KMS proof (anyone may relay; here carol, a third party).
  async function playRound(id, moveA, moveB) {
    await (await submit(id, alice, moveA)).wait();
    await (await submit(id, bob, moveB)).wait();
    const g = await contract.getGame(id);
    expect(g.state).to.equal(2n); // AwaitingReveal
    const dec = await fhevm.publicDecrypt([g.resultHandle]);
    const clear = dec.clearValues[g.resultHandle];
    await (await contract.connect(carol).finalizeRound(id, dec.abiEncodedClearValues, dec.decryptionProof)).wait();
    return Number(clear);
  }

  it("best-of-5: rock beats scissors 3-0, game finishes, winner set", async function () {
    const id = await newGame();
    for (let r = 1; r <= 3; r++) {
      expect(await playRound(id, ROCK, SCISSORS)).to.equal(1);
      const g = await contract.getGame(id);
      expect(g.score1).to.equal(BigInt(r));
      expect(g.score2).to.equal(0n);
    }
    const g = await contract.getGame(id);
    expect(g.state).to.equal(3n); // Finished
    expect(g.winner).to.equal(alice.address);
  });

  it("all matchups + draw, 5-round cap decides on score", async function () {
    const id = await newGame();
    expect(await playRound(id, ROCK, ROCK)).to.equal(0); // draw
    expect(await playRound(id, PAPER, ROCK)).to.equal(1); // paper > rock
    expect(await playRound(id, PAPER, SCISSORS)).to.equal(2); // scissors > paper
    expect(await playRound(id, SCISSORS, PAPER)).to.equal(1); // scissors > paper
    expect(await playRound(id, ROCK, PAPER)).to.equal(2); // paper > rock
    const g = await contract.getGame(id);
    expect(g.state).to.equal(3n);
    expect(g.score1).to.equal(2n);
    expect(g.score2).to.equal(2n);
    expect(g.winner).to.equal(ethers.ZeroAddress); // drawn game at the cap
  });

  it("invalid move (>2) loses the round; both invalid draws — computed in FHE", async function () {
    const id = await newGame();
    expect(await playRound(id, 7, ROCK)).to.equal(2); // alice invalid -> bob
    expect(await playRound(id, ROCK, 255)).to.equal(1); // bob invalid -> alice
    expect(await playRound(id, 3, 200)).to.equal(0); // both invalid -> draw
    const g = await contract.getGame(id);
    expect(g.score1).to.equal(1n);
    expect(g.score2).to.equal(1n);
    expect(g.state).to.equal(1n); // still Active, round 4
    expect(g.round).to.equal(4n);
  });

  it("forged cleartext / proof cannot finalize a round", async function () {
    const id = await newGame();
    await (await submit(id, alice, ROCK)).wait();
    await (await submit(id, bob, PAPER)).wait(); // true result: 2 (bob)
    const g = await contract.getGame(id);
    const dec = await fhevm.publicDecrypt([g.resultHandle]);
    expect(Number(dec.clearValues[g.resultHandle])).to.equal(2);
    // Claim alice won instead, reusing the real proof -> must revert.
    const forged = ethers.AbiCoder.defaultAbiCoder().encode(["uint8"], [1]);
    await expect(contract.finalizeRound(id, forged, dec.decryptionProof)).to.be.reverted;
    // Empty proof -> must revert.
    await expect(contract.finalizeRound(id, dec.abiEncodedClearValues, "0x")).to.be.reverted;
    // Honest finalize still works afterwards.
    await (await contract.finalizeRound(id, dec.abiEncodedClearValues, dec.decryptionProof)).wait();
    expect((await contract.getGame(id)).score2).to.equal(1n);
  });

  it("guards: join own game, non-player move, double move, move before join", async function () {
    const id = await contract.nextGameId();
    await (await contract.connect(alice).createGame()).wait();
    await expect(contract.connect(alice).joinGame(id)).to.be.revertedWithCustomError(contract, "CannotJoinOwnGame");
    const enc = await fhevm.createEncryptedInput(addr, alice.address).add8(ROCK).encrypt();
    await expect(contract.connect(alice).submitMove(id, enc.handles[0], enc.inputProof))
      .to.be.revertedWithCustomError(contract, "WrongState");
    await (await contract.connect(bob).joinGame(id)).wait();
    const encC = await fhevm.createEncryptedInput(addr, carol.address).add8(ROCK).encrypt();
    await expect(contract.connect(carol).submitMove(id, encC.handles[0], encC.inputProof))
      .to.be.revertedWithCustomError(contract, "NotAPlayer");
    await (await submit(id, alice, ROCK)).wait();
    await expect(submit(id, alice, PAPER)).to.be.revertedWithCustomError(contract, "AlreadyMoved");
  });

  it("timeout: player who moved wins by forfeit; nobody moved = draw", async function () {
    const id1 = await newGame();
    await (await submit(id1, bob, PAPER)).wait();
    await expect(contract.claimTimeout(id1)).to.be.revertedWithCustomError(contract, "DeadlineNotReached");
    await ethers.provider.send("evm_increaseTime", [24 * 3600 + 1]);
    await ethers.provider.send("evm_mine", []);
    await (await contract.connect(carol).claimTimeout(id1)).wait();
    let g = await contract.getGame(id1);
    expect(g.state).to.equal(3n);
    expect(g.winner).to.equal(bob.address);

    const id2 = await newGame();
    await ethers.provider.send("evm_increaseTime", [24 * 3600 + 1]);
    await ethers.provider.send("evm_mine", []);
    await (await contract.claimTimeout(id2)).wait();
    g = await contract.getGame(id2);
    expect(g.state).to.equal(3n);
    expect(g.winner).to.equal(ethers.ZeroAddress);
  });

  it("cancel while waiting for opponent", async function () {
    const id = await contract.nextGameId();
    await (await contract.connect(alice).createGame()).wait();
    await expect(contract.connect(bob).cancelGame(id)).to.be.revertedWithCustomError(contract, "NotAPlayer");
    await (await contract.connect(alice).cancelGame(id)).wait();
    expect((await contract.getGame(id)).state).to.equal(3n);
  });
});

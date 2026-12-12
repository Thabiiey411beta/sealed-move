// Play a FULL best-of-5 game on Sepolia with the two testnet wallets:
// create -> join -> rounds of encrypted moves -> publicDecrypt ->
// finalizeRound with KMS proof, until state=Finished.
// Run: npx hardhat run scripts/play-full-game.js --network sepolia
const fs = require("fs");
const path = require("path");
const { ethers, fhevm } = require("hardhat");

const MOVES = [
  [0, 2], // rock vs scissors -> P1
  [1, 0], // paper vs rock -> P1
  [2, 1], // scissors vs paper -> P1 (3-0, game finished)
];
const NAMES = ["rock", "paper", "scissors"];

async function main() {
  await fhevm.initializeCLIApi();
  const [p1, p2] = await ethers.getSigners();
  if (!p1 || !p2) throw new Error("Need two testnet wallets");
  const address =
    process.env.SEALED_MOVE_ADDRESS ||
    JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "sepolia.json"), "utf8")).address;
  const contract = await ethers.getContractAt("SealedMove", address);
  console.log(`Contract ${address}\nP1 ${p1.address}\nP2 ${p2.address}`);
  console.log(`Balances: P1 ${ethers.formatEther(await ethers.provider.getBalance(p1.address))} ETH, P2 ${ethers.formatEther(await ethers.provider.getBalance(p2.address))} ETH`);

  let tx;
  let gameId;
  if (process.env.GAME_ID !== undefined) {
    gameId = BigInt(process.env.GAME_ID);
    const g = await contract.getGame(gameId);
    console.log(`Resuming game ${gameId}: state=${g.state} round=${g.round} score=${g.score1}-${g.score2}`);
    if (Number(g.state) !== 1) throw new Error(`Game ${gameId} not Active (state=${g.state})`);
  } else {
    gameId = await contract.nextGameId();
    tx = await contract.connect(p1).createGame();
    console.log(`createGame(${gameId}) tx ${tx.hash}`);
    await tx.wait();
    tx = await contract.connect(p2).joinGame(gameId);
    console.log(`joinGame tx ${tx.hash}`);
    await tx.wait();
  }

  for (let round = 0; round < MOVES.length; round++) {
    const [m1, m2] = MOVES[round];
    console.log(`\nRound ${round + 1}: P1 ${NAMES[m1]} vs P2 ${NAMES[m2]} (encrypted)`);
    for (const [player, move] of [[p1, m1], [p2, m2]]) {
      const enc = await fhevm.createEncryptedInput(address, player.address).add8(move).encrypt();
      tx = await contract.connect(player).submitMove(gameId, enc.handles[0], enc.inputProof);
      console.log(`submitMove(${player.address}) tx ${tx.hash}`);
      await tx.wait();
    }
    const g = await contract.getGame(gameId);
    console.log(`State=${g.state} (2=AwaitingReveal) resultHandle=${g.resultHandle}`);
    const dec = await fhevm.publicDecrypt([g.resultHandle]);
    console.log(`Clear result: ${dec.clearValues[g.resultHandle]} (0 draw, 1 P1, 2 P2)`);
    tx = await contract.connect(p1).finalizeRound(gameId, dec.abiEncodedClearValues, dec.decryptionProof);
    console.log(`finalizeRound tx ${tx.hash}`);
    await tx.wait();
    const after = await contract.getGame(gameId);
    console.log(`After round ${round + 1}: round=${after.round} score=${after.score1}-${after.score2} state=${after.state} winner=${after.winner}`);
    if (Number(after.state) === 3) break;
  }

  const final = await contract.getGame(gameId);
  console.log(`\nFINAL gameId=${gameId} score=${final.score1}-${final.score2} state=${final.state} winner=${final.winner}`);
  console.log(`Balances after: P1 ${ethers.formatEther(await ethers.provider.getBalance(p1.address))} ETH, P2 ${ethers.formatEther(await ethers.provider.getBalance(p2.address))} ETH`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Play one full round on Sepolia with the two testnet wallets:
// create -> join -> both submit encrypted moves -> publicDecrypt result
// -> finalizeRound with KMS proof. Run: npm run play:sepolia
// Moves via env: MOVE1=0 MOVE2=2 (0 rock, 1 paper, 2 scissors).
// Contract address: SEALED_MOVE_ADDRESS or deployments/sepolia.json.
const fs = require("fs");
const path = require("path");
const { ethers, fhevm } = require("hardhat");

async function main() {
  await fhevm.initializeCLIApi(); // required outside `hardhat test` (Sepolia/localhost only)
  const [p1, p2] = await ethers.getSigners();
  if (!p1 || !p2) throw new Error("Need two testnet wallets: ~/.zama-sealed-move/{deployer,player2}.key");
  let address = process.env.SEALED_MOVE_ADDRESS;
  if (!address) {
    address = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "deployments", "sepolia.json"), "utf8")).address;
  }
  const contract = await ethers.getContractAt("SealedMove", address);
  const move1 = Number(process.env.MOVE1 ?? 0);
  const move2 = Number(process.env.MOVE2 ?? 2);
  console.log(`Contract ${address}\nP1 ${p1.address} move=${move1}\nP2 ${p2.address} move=${move2}`);

  const gameId = await contract.nextGameId();
  let tx = await contract.connect(p1).createGame();
  console.log(`createGame(${gameId}) tx ${tx.hash}`);
  await tx.wait();
  tx = await contract.connect(p2).joinGame(gameId);
  console.log(`joinGame tx ${tx.hash}`);
  await tx.wait();

  for (const [player, move] of [[p1, move1], [p2, move2]]) {
    const enc = await fhevm.createEncryptedInput(address, player.address).add8(move).encrypt();
    tx = await contract.connect(player).submitMove(gameId, enc.handles[0], enc.inputProof);
    console.log(`submitMove(${player.address}) tx ${tx.hash}`);
    await tx.wait();
  }

  const g = await contract.getGame(gameId);
  console.log(`State=${g.state} (2=AwaitingReveal) resultHandle=${g.resultHandle}`);
  console.log("Publicly decrypting result handle via relayer (KMS)...");
  const dec = await fhevm.publicDecrypt([g.resultHandle]);
  console.log(`Clear result: ${dec.clearValues[g.resultHandle]} (0 draw, 1 P1, 2 P2)`);

  tx = await contract.connect(p1).finalizeRound(gameId, dec.abiEncodedClearValues, dec.decryptionProof);
  console.log(`finalizeRound tx ${tx.hash}`);
  await tx.wait();
  const after = await contract.getGame(gameId);
  console.log(
    `After: round=${after.round} score=${after.score1}-${after.score2} state=${after.state} winner=${after.winner}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

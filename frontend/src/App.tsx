import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONTRACT_ADDRESS,
  GAME_STATES,
  MOVES,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_CHAIN_ID_HEX,
  SEPOLIA_EXPLORER,
  SEPOLIA_RPC_URL,
  ZERO_ADDRESS,
  isContractConfigured,
  type MoveValue,
} from "./config";
import { describeError, fetchGame, gameIdFromReceipt, getContract, type GameState } from "./contract";
import { encryptMove, publicDecryptHandles } from "./fhe";
import MinerApp from "./MinerApp";
import { LockIcon, PaperIcon, PickIcon, RockIcon, ScissorsIcon, TrophyIcon, UnlockIcon, VaultIcon, WarnIcon } from "./icons";

const MOVE_ICONS = [RockIcon, PaperIcon, ScissorsIcon];

const ZERO = ZERO_ADDRESS;
const short = (a: string) => (a && a !== ZERO ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—");

type Busy = "" | "connect" | "create" | "join" | "encrypt" | "submit" | "reveal" | "load" | "cancel" | "timeout";

function DuelApp() {
  const [account, setAccount] = useState<string>("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [hasWallet] = useState(() => typeof window !== "undefined" && Boolean(window.ethereum));
  const [gameIdInput, setGameIdInput] = useState("");
  const [gameId, setGameId] = useState<bigint | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [selectedMove, setSelectedMove] = useState<MoveValue | null>(null);
  const [submittedRound, setSubmittedRound] = useState<number | null>(null);
  const [busy, setBusy] = useState<Busy>("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState("");
  const [revealed, setRevealed] = useState("");
  const pollRef = useRef<number | null>(null);

  const wrongNetwork = chainId !== null && chainId !== SEPOLIA_CHAIN_ID;
  const canPlay = isContractConfigured && Boolean(account) && !wrongNetwork;

  const refreshChain = useCallback(async () => {
    if (!window.ethereum) return;
    const hex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
    setChainId(parseInt(hex, 16));
  }, []);

  useEffect(() => {
    void refreshChain().catch(() => undefined);
    const onAccounts = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      setAccount(accounts?.[0] ?? "");
    };
    const onChain = () => void refreshChain().catch(() => undefined);
    window.ethereum?.on?.("accountsChanged", onAccounts);
    window.ethereum?.on?.("chainChanged", onChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", onAccounts);
      window.ethereum?.removeListener?.("chainChanged", onChain);
    };
  }, [refreshChain]);

  const loadGame = useCallback(async (id: bigint, quiet = false) => {
    if (!quiet) setBusy("load");
    try {
      setGame(await fetchGame(id));
      if (!quiet) setError("");
    } catch (err) {
      if (!quiet) setError(`Could not load game ${id}: ${describeError(err)}`);
    } finally {
      if (!quiet) setBusy("");
    }
  }, []);

  // Poll on-chain state while a game is open (opponent moves / reveal land here).
  useEffect(() => {
    if (gameId === null || !isContractConfigured) return;
    void loadGame(gameId);
    pollRef.current = window.setInterval(() => void loadGame(gameId, true), 4000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [gameId, loadGame]);

  async function switchToSepolia() {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
      });
    } catch (err) {
      if ((err as { code?: number })?.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: SEPOLIA_CHAIN_ID_HEX,
              chainName: "Ethereum Sepolia",
              nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
              rpcUrls: [SEPOLIA_RPC_URL],
              blockExplorerUrls: [SEPOLIA_EXPLORER],
            },
          ],
        });
      } else {
        throw err;
      }
    }
    await refreshChain();
  }

  async function connect() {
    setError("");
    if (!window.ethereum) {
      setError("No injected wallet detected. Install MetaMask (or a compatible wallet) and reload.");
      return;
    }
    setBusy("connect");
    try {
      const accounts = (await window.ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];
      setAccount(accounts[0] ?? "");
      await refreshChain();
      const hex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
      if (parseInt(hex, 16) !== SEPOLIA_CHAIN_ID) await switchToSepolia();
      setStatus("Wallet connected on Sepolia.");
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy("");
    }
  }

  async function runTx(label: Busy, fn: () => Promise<{ hash: string; wait: () => Promise<unknown> }>) {
    setError("");
    setTxHash("");
    setBusy(label);
    try {
      const tx = await fn();
      setTxHash(tx.hash);
      setStatus("Transaction sent — waiting for confirmation…");
      const receipt = await tx.wait();
      setStatus("Transaction confirmed.");
      return receipt as { logs: never[] } | null;
    } catch (err) {
      setError(describeError(err));
      setStatus("");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function createGame() {
    const contract = await getContract();
    const receipt = await runTx("create", () => contract.createGame());
    if (!receipt) return;
    const id = await gameIdFromReceipt(receipt as never);
    if (id !== null) {
      setGameId(id);
      setGameIdInput(String(id));
      setStatus(`Room created. Share game ID ${id} with your opponent.`);
    } else {
      setStatus("Room created, but the GameCreated event was not found in the receipt — check the explorer and enter the ID manually.");
    }
  }

  async function joinGame() {
    const id = parseGameId();
    if (id === null) return;
    const contract = await getContract();
    const receipt = await runTx("join", () => contract.joinGame(id));
    if (receipt) {
      setGameId(id);
      setStatus(`Joined game ${id}. Pick your sealed move.`);
    }
  }

  async function cancelGame() {
    if (gameId === null) return;
    const contract = await getContract();
    const receipt = await runTx("cancel", () => contract.cancelGame(gameId));
    if (receipt) {
      setStatus("Room cancelled. Create a new room whenever you're ready.");
      await loadGame(gameId, true);
    }
  }

  async function claimTimeout() {
    if (gameId === null) return;
    const contract = await getContract();
    const receipt = await runTx("timeout", () => contract.claimTimeout(gameId));
    if (receipt) {
      setStatus("Timeout claimed — the game is finished.");
      await loadGame(gameId, true);
    }
  }

  function parseGameId(): bigint | null {
    try {
      const id = BigInt(gameIdInput.trim());
      if (id < 0n) throw new Error("negative");
      return id;
    } catch {
      setError("Enter a valid numeric game ID.");
      return null;
    }
  }

  function openGame() {
    const id = parseGameId();
    if (id !== null) {
      setError("");
      setGameId(id);
    }
  }

  async function submitMove() {
    if (gameId === null || selectedMove === null || !game) return;
    setError("");
    setBusy("encrypt");
    setStatus("Encrypting your move in this browser (FHE)… your move never leaves it in plaintext.");
    try {
      const { handle, inputProof } = await encryptMove(CONTRACT_ADDRESS, account, selectedMove);
      setBusy("submit");
      setStatus("Sealed. Confirm the submitMove transaction in your wallet…");
      const contract = await getContract();
      const tx = await contract.submitMove(gameId, handle, inputProof);
      setTxHash(tx.hash);
      await tx.wait();
      setSubmittedRound(game.round);
      setSelectedMove(null);
      setStatus("Move sealed on-chain. Waiting for your opponent / the reveal.");
      await loadGame(gameId, true);
    } catch (err) {
      setError(describeError(err));
      setStatus("");
    } finally {
      setBusy("");
    }
  }

  async function reveal() {
    if (gameId === null) return;
    setError("");
    setBusy("reveal");
    setStatus("Asking the Zama KMS to publicly decrypt the round result (this can take a while)…");
    try {
      const contract = await getContract();
      // Fresh read: resultHandle comes from getGame() and is only
      // publicly decryptable while state === 2 (AwaitingReveal).
      const fresh = await fetchGame(gameId);
      setGame(fresh);
      if (fresh.state !== 2) {
        throw new Error("The round isn't awaiting reveal yet (both moves must be in first).");
      }
      const handle = fresh.resultHandle;
      if (!handle || /^0x0+$/.test(handle)) {
        throw new Error("Contract returned an empty result handle — the round may not be ready to reveal yet.");
      }
      const result = await publicDecryptHandles([handle]);
      const clear = Object.values(result.clearValues)[0];
      setStatus("Decrypted. Submitting the proof on-chain to finalize the round…");
      const tx = await contract.finalizeRound(
        gameId,
        result.abiEncodedClearValues,
        result.decryptionProof,
      );
      setTxHash(tx.hash);
      await tx.wait();
      const code = Number(clear);
      setRevealed(
        code === 0
          ? `Round ${fresh.round} was a draw — it still counts toward the 5-round cap.`
          : `Round ${fresh.round}: player ${code} takes the round.`,
      );
      setStatus("Round finalized on-chain.");
      await loadGame(gameId, true);
    } catch (err) {
      setError(`Reveal failed: ${describeError(err)}`);
      setStatus("");
    } finally {
      setBusy("");
    }
  }

  const isP1 = game && account && game.player1.toLowerCase() === account.toLowerCase();
  const isP2 = game && account && game.player2.toLowerCase() === account.toLowerCase();
  const myMoved = game ? (isP1 ? game.move1In : isP2 ? game.move2In : false) : false;
  const oppMoved = game ? (isP1 ? game.move2In : isP2 ? game.move1In : false) : false;
  const bothMoved = Boolean(game?.move1In && game?.move2In);
  const finished = game?.state === 3;
  // Winner comes from the contract, not derived from scores: timeout
  // forfeits and the 5-round cap are decided on-chain. winner = 0x0…
  // on a finished game means a draw — or a cancelled waiting room if
  // player2 never joined.
  const winner = game && finished && game.winner !== ZERO ? game.winner : null;
  const cancelled = Boolean(finished && !winner && game?.player2 === ZERO);
  const drawn = Boolean(finished && !winner && !cancelled);
  const deadlinePassed = Boolean(
    game && game.state === 1 && game.roundDeadline > 0 && Date.now() / 1000 > game.roundDeadline,
  );

  return (
    <>
      <header className="hero">
        <p className="eyebrow">Zama Protocol · FHEVM · Sepolia testnet</p>
        <h1>Sealed <span className="grad">Move</span> — Duel Mode</h1>
        <p className="tagline">
          Best-of-5 rock · paper · scissors where neither player can see the other's move.
          Every move is FHE-encrypted in your browser before it touches the chain — the
          contract judges ciphertext, and only the round result is ever decrypted.
        </p>
        <div className="walletbar">
          {account ? (
            <span className="pill ok"><span className="dot" />{short(account)}{wrongNetwork ? " · wrong network" : " · Sepolia"}</span>
          ) : (
            <button className="primary" onClick={connect} disabled={busy !== ""}>
              {busy === "connect" ? "Connecting…" : "Connect wallet"}
            </button>
          )}
          {account && wrongNetwork && (
            <button className="primary" onClick={() => void switchToSepolia().catch((e) => setError(describeError(e)))}>
              Switch to Sepolia
            </button>
          )}
          <span className="pill">First to 3 · max 5 rounds · draws count</span>
          <span className="pill">Testnet only — no real funds</span>
        </div>
        {!hasWallet && (
          <p className="banner warn">
            No injected wallet detected. Install MetaMask (or a compatible wallet), fund it with
            Sepolia test ETH from a faucet, then reload this page.
          </p>
        )}
        {!isContractConfigured && (
          <p className="banner warn">
            <strong>Contract not deployed yet.</strong> This is the live UI in demo state — no
            games, scores or results are faked. Once the Sealed Move contract is deployed to
            Sepolia and <code>VITE_CONTRACT_ADDRESS</code> is set, create / join / play unlock here.
          </p>
        )}
        {isContractConfigured && (
          <p className="contractline">
            Contract{" "}
            <a href={`${SEPOLIA_EXPLORER}/address/${CONTRACT_ADDRESS}`} target="_blank" rel="noreferrer">
              {short(CONTRACT_ADDRESS)}
            </a>{" "}
            on Sepolia
          </p>
        )}
      </header>

      <section className="card">
        <h2>1 · Enter a room</h2>
        <div className="row">
          <button className="primary" onClick={createGame} disabled={!canPlay || busy !== ""}>
            {busy === "create" ? "Creating…" : "Create room"}
          </button>
          <span className="or">or</span>
          <input
            value={gameIdInput}
            onChange={(e) => setGameIdInput(e.target.value)}
            placeholder="Game ID"
            inputMode="numeric"
            aria-label="Game ID"
          />
          <button onClick={joinGame} disabled={!canPlay || busy !== "" || !gameIdInput.trim()}>
            {busy === "join" ? "Joining…" : "Join game"}
          </button>
          <button onClick={openGame} disabled={!isContractConfigured || !gameIdInput.trim()}>
            Spectate / load
          </button>
        </div>
        {!account && isContractConfigured && <p className="hint">Connect your wallet to create or join a room.</p>}
        {gameId !== null && (
          <p className="hint">
            Game ID <strong>{String(gameId)}</strong> — share it with your opponent so they can join.
          </p>
        )}
      </section>

      {game && gameId !== null && (
        <section className="card">
          <h2>2 · The duel</h2>
          <div className="scoreboard">
            <div className={isP1 ? "player me" : "player"}>
              <span className="pname">Player 1 {isP1 ? "(you)" : ""}</span>
              <span className="paddr">{short(game.player1)}</span>
              <span className="pscore">{game.score1}</span>
              <span className="pmoved">{game.move1In ? <><LockIcon size={13} /> move sealed</> : "thinking…"}</span>
            </div>
            <div className="vs">
              <span>Round {game.round}</span>
              <strong>VS</strong>
              <span>{GAME_STATES[game.state] ?? `State ${game.state}`}</span>
            </div>
            <div className={isP2 ? "player me" : "player"}>
              <span className="pname">Player 2 {isP2 ? "(you)" : ""}</span>
              <span className="paddr">{game.player2 === ZERO ? "waiting to join…" : short(game.player2)}</span>
              <span className="pscore">{game.score2}</span>
              <span className="pmoved">{game.move2In ? <><LockIcon size={13} /> move sealed</> : "thinking…"}</span>
            </div>
          </div>
          <div className="pips" aria-label="Score progress, first to 3">
            {[0, 1, 2].map((i) => (
              <span key={`a${i}`} className={game.score1 > i ? "pip on" : "pip"} />
            ))}
            <span className="pipsep">—</span>
            {[0, 1, 2].map((i) => (
              <span key={`b${i}`} className={game.score2 > i ? "pip on alt" : "pip"} />
            ))}
          </div>

          {finished ? (
            <p className="banner result">
              {cancelled ? (
                <>Room cancelled before an opponent joined. Create a new room whenever you're ready.</>
              ) : drawn ? (
                <>Game over — it's a draw, {game.score1}–{game.score2}. Create a new room for a rematch.</>
              ) : winner ? (
                <>
                  Game over — {short(winner)} wins {game.score1}–{game.score2}
                  {winner.toLowerCase() === account.toLowerCase() ? " — that's you!" : ""}. Create a
                  new room for a rematch.
                </>
              ) : (
                <>Game over — final score {game.score1}–{game.score2}.</>
              )}
            </p>
          ) : game.state === 0 ? (
            <>
              <p className="banner">Waiting for player 2 to join with game ID {String(gameId)}…</p>
              {isP1 && (
                <div className="row">
                  <button onClick={cancelGame} disabled={!canPlay || busy !== ""}>
                    {busy === "cancel" ? "Cancelling…" : "Cancel room"}
                  </button>
                </div>
              )}
            </>
          ) : game.state === 2 ? (
            <>
              <p className="banner">
                Both moves are sealed. The encrypted result is ready — anyone can trigger the
                reveal: the Zama KMS publicly decrypts it and the proof is verified on-chain
                before scores update. The moves themselves are never decrypted.
              </p>
              <div className="row">
                <button className="primary big alt" onClick={reveal} disabled={!canPlay || busy !== ""}>
                  <UnlockIcon size={18} />{busy === "reveal" ? "Revealing…" : "Reveal round result"}
                </button>
              </div>
              {revealed && <p className="banner result">{revealed}</p>}
            </>
          ) : (
            <>
              <h3>Pick your sealed move</h3>
              <div className="moves">
                {MOVES.map((m) => (
                  <button
                    key={m.value}
                    className={selectedMove === m.value ? "move selected" : "move"}
                    onClick={() => setSelectedMove(m.value)}
                    disabled={!canPlay || busy !== "" || myMoved || !(isP1 || isP2)}
                  >
                    {(() => { const MoveIcon = MOVE_ICONS[m.value]; return <MoveIcon size={38} />; })()}
                    <span>{m.name}</span>
                    <small>beats {m.beats}</small>
                  </button>
                ))}
              </div>
              {!(isP1 || isP2) && account && (
                <p className="hint">You're spectating — this wallet isn't a player in this game.</p>
              )}
              {myMoved && !bothMoved && (
                <p className="banner">Your move is sealed. Waiting for your opponent to seal theirs…</p>
              )}
              {!myMoved && oppMoved && (isP1 || isP2) && (
                <p className="banner">Your opponent has sealed their move. Yours is still hidden from them — pick now.</p>
              )}
              {submittedRound !== null && submittedRound === game.round && !myMoved && (
                <p className="hint">Move submitted for round {submittedRound}; refreshing on-chain state…</p>
              )}
              <div className="row">
                <button
                  className="primary big"
                  onClick={submitMove}
                  disabled={!canPlay || busy !== "" || selectedMove === null || myMoved || !(isP1 || isP2)}
                >
                  {busy === "encrypt"
                    ? "Encrypting (FHE)…"
                    : busy === "submit"
                      ? "Submitting…"
                      : "Seal & submit move"}
                </button>
                {deadlinePassed && (
                  <button className="primary big alt" onClick={claimTimeout} disabled={!canPlay || busy !== ""}>
                    {busy === "timeout" ? "Claiming…" : "Claim timeout"}
                  </button>
                )}
              </div>
              {game.roundDeadline > 0 && (
                <p className="hint">
                  Round deadline: {new Date(game.roundDeadline * 1000).toLocaleString()} (1 day
                  per round). If it passes with only one move in, that player wins by forfeit via
                  claim timeout; if neither moved, the game is drawn.
                </p>
              )}
              {revealed && <p className="banner result">{revealed}</p>}
            </>
          )}
        </section>
      )}

      {(status || error || txHash) && (
        <section className="card slim" aria-live="polite">
          {status && <p className="status">{status}</p>}
          {error && <p className="error"><WarnIcon size={16} />{error}</p>}
          {txHash && (
            <p className="hint">
              Tx{" "}
              <a href={`${SEPOLIA_EXPLORER}/tx/${txHash}`} target="_blank" rel="noreferrer">
                {txHash.slice(0, 14)}…
              </a>
            </p>
          )}
        </section>
      )}

      <footer>
        <p>
          How it works: your move is encrypted client-side with the Zama relayer SDK
          (<code>createEncryptedInput(contract, you).add8(move)</code>), bound to this contract
          and your address so it can't be replayed. The contract compares ciphertexts
          homomorphically; only the result handle is made publicly decryptable. Sepolia testnet
          only — never use a wallet holding real funds.
        </p>
      </footer>
    </>
  );
}

export default function App() {
  const [mode, setMode] = useState<"miner" | "duel">("miner");
  return (
    <main className={`page ${mode}`}>
      <div className="topbar">
        <div className="wordmark">
          <span className="mark"><VaultIcon size={21} /></span>
          <span>
            Sealed Miner
            <small>Confidential gaming · Zama FHEVM</small>
          </span>
        </div>
        <nav className="modetabs" aria-label="Game mode">
          <button
            className={mode === "miner" ? "modetab active" : "modetab"}
            onClick={() => setMode("miner")}
          >
            <PickIcon size={17} /> Sealed Miner <small>solo tycoon</small>
          </button>
          <button
            className={mode === "duel" ? "modetab active" : "modetab"}
            onClick={() => setMode("duel")}
          >
            <LockIcon size={16} /> Sealed Move <small>duel mode</small>
          </button>
        </nav>
      </div>
      {mode === "miner" ? <MinerApp /> : <DuelApp />}
      <footer>
        <p>
          This is an independent developer project built with the Zama Protocol. It is not
          affiliated with, endorsed by, or sponsored by Zama.
        </p>
      </footer>
    </main>
  );
}

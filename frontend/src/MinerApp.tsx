import { useCallback, useEffect, useRef, useState } from "react";
import {
  SEPOLIA_CHAIN_ID,
  SEPOLIA_CHAIN_ID_HEX,
  SEPOLIA_EXPLORER,
  SEPOLIA_RPC_URL,
} from "./config";
import { describeError, getSigner } from "./contract";
import { encryptTier, publicDecryptHandles, userDecryptVault } from "./fhe";
import {
  MINER_ADDRESS,
  MINER_STATES,
  RIGS,
  fetchMiner,
  getMinerContract,
  type MinerState,
} from "./miner";

const short = (a: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—");
const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M`
  : n >= 10_000 ? `${(n / 1_000).toFixed(1)}k`
  : Math.floor(n).toLocaleString();

const MILESTONES = [
  { at: 1_000, label: "⛏️ First thousand" },
  { at: 10_000, label: "💎 Five figures" },
  { at: 100_000, label: "🏦 Whale territory" },
  { at: 1_000_000, label: "👑 Mining empire" },
];

type Busy = "" | "connect" | "start" | "claim" | "buy" | "decrypt" | "cashout" | "finalize";

interface Floater { id: number; x: number; text: string }

export default function MinerApp() {
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [hasWallet] = useState(() => typeof window !== "undefined" && Boolean(window.ethereum));
  const [miner, setMiner] = useState<MinerState | null>(null);
  const [vault, setVault] = useState<{ balance: bigint; hashpower: bigint } | null>(null);
  const [busy, setBusy] = useState<Busy>("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState("");
  const [finalScore, setFinalScore] = useState<string>("");

  // Local idle layer: instant fun, clearly an estimate. The encrypted
  // on-chain vault is the real state; sync buttons reconcile the two.
  const [coins, setCoins] = useState(() => Number(localStorage.getItem("sm-coins") ?? 200));
  const [hash, setHash] = useState(() => Number(localStorage.getItem("sm-hash") ?? 10));
  const [owned, setOwned] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem("sm-owned") ?? "[0,0,0,0]"); }
    catch { return [0, 0, 0, 0]; }
  });
  const [taps, setTaps] = useState(0);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [shake, setShake] = useState(0);
  const coinsRef = useRef(coins);
  coinsRef.current = coins;

  const wrongNetwork = chainId !== null && chainId !== SEPOLIA_CHAIN_ID;
  const canTx = Boolean(account) && !wrongNetwork;
  const mining = miner?.state === 1;
  const awaiting = miner?.state === 2;

  // Idle tick: local estimate grows at hashpower/sec (vein unknown, so
  // the real vault grows 1x-4x faster — a pleasant surprise at claim).
  useEffect(() => {
    const iv = window.setInterval(() => setCoins((c) => c + hash / 10), 100);
    return () => window.clearInterval(iv);
  }, [hash]);

  useEffect(() => {
    const iv = window.setInterval(() => {
      localStorage.setItem("sm-coins", String(Math.floor(coinsRef.current)));
      localStorage.setItem("sm-hash", String(hash));
      localStorage.setItem("sm-owned", JSON.stringify(owned));
    }, 2000);
    return () => window.clearInterval(iv);
  }, [hash, owned]);

  const refreshChain = useCallback(async () => {
    if (!window.ethereum) return;
    const hex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
    setChainId(parseInt(hex, 16));
  }, []);

  const refreshMiner = useCallback(async (who: string) => {
    if (!who) return;
    try { setMiner(await fetchMiner(who)); } catch { /* RPC hiccup; keep last */ }
  }, []);

  useEffect(() => {
    void refreshChain().catch(() => undefined);
    const onAccounts = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      setAccount(accounts?.[0] ?? "");
      setVault(null);
    };
    const onChain = () => void refreshChain().catch(() => undefined);
    window.ethereum?.on?.("accountsChanged", onAccounts);
    window.ethereum?.on?.("chainChanged", onChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", onAccounts);
      window.ethereum?.removeListener?.("chainChanged", onChain);
    };
  }, [refreshChain]);

  useEffect(() => { if (account) void refreshMiner(account); }, [account, refreshMiner]);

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
          params: [{
            chainId: SEPOLIA_CHAIN_ID_HEX,
            chainName: "Ethereum Sepolia",
            nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
            rpcUrls: [SEPOLIA_RPC_URL],
            blockExplorerUrls: [SEPOLIA_EXPLORER],
          }],
        });
      } else throw err;
    }
    await refreshChain();
  }

  async function connect() {
    setError("");
    if (!window.ethereum) {
      setError("No injected wallet detected. You can still play the local demo — install MetaMask to mine on-chain.");
      return;
    }
    setBusy("connect");
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      setAccount(accounts[0] ?? "");
      await refreshChain();
      const hex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
      if (parseInt(hex, 16) !== SEPOLIA_CHAIN_ID) await switchToSepolia();
      setStatus("Wallet connected on Sepolia. Start your sealed mine below.");
      if (accounts[0]) await refreshMiner(accounts[0]);
    } catch (err) {
      setError(describeError(err));
    } finally { setBusy(""); }
  }

  function tap(e: React.MouseEvent<HTMLButtonElement>) {
    const gain = Math.max(1, Math.round(hash / 2));
    setCoins((c) => c + gain);
    setTaps((t) => t + 1);
    setShake((s) => s + 1);
    const rect = e.currentTarget.getBoundingClientRect();
    const id = Date.now() + Math.random();
    setFloaters((f) => [...f.slice(-7), {
      id, x: ((e.clientX - rect.left) / rect.width) * 100, text: `+${gain}`,
    }]);
    window.setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 900);
  }

  async function runTx(label: Busy, fn: () => Promise<{ hash: string; wait: () => Promise<unknown> }>) {
    setError(""); setTxHash(""); setBusy(label);
    try {
      const tx = await fn();
      setTxHash(tx.hash);
      setStatus("Transaction sent — waiting for confirmation…");
      await tx.wait();
      setStatus("Transaction confirmed.");
      await refreshMiner(account);
      return true;
    } catch (err) {
      setError(describeError(err));
      setStatus("");
      return false;
    } finally { setBusy(""); }
  }

  async function startMining() {
    const contract = await getMinerContract();
    if (await runTx("start", () => contract.startMining())) {
      setFinalScore("");
      setVault(null);
      setStatus("⛏️ Your sealed mine is live: 200 coins, 10 hashpower, and a secret lucky-vein multiplier (1x–4x) nobody knows — not even you.");
    }
  }

  async function claimYield() {
    const contract = await getMinerContract();
    if (await runTx("claim", () => contract.claimYield())) {
      setStatus("Yield claimed into your encrypted vault. Decrypt it below to see your real balance.");
    }
  }

  async function buyRig(tier: number) {
    const rig = RIGS[tier];
    if (mining && canTx) {
      // Real purchase: tier encrypted in-browser; affordability checked
      // homomorphically on-chain. Insufficient funds = silent no-op.
      setError(""); setBusy("buy");
      setStatus(`Encrypting your ${rig.name} purchase (FHE) — observers won't see the tier, or whether it succeeded…`);
      try {
        const { handle, inputProof } = await encryptTier(MINER_ADDRESS, account, tier);
        const contract = await getMinerContract();
        const tx = await contract.buyRig(handle, inputProof);
        setTxHash(tx.hash);
        await tx.wait();
        setCoins((c) => Math.max(0, c - rig.cost));
        setHash((h) => h + rig.power);
        setOwned((o) => o.map((n, i) => (i === tier ? n + 1 : n)));
        setStatus(`${rig.glyph} ${rig.name} purchase sealed on-chain (estimate updated locally — decrypt your vault to verify the real numbers).`);
        await refreshMiner(account);
      } catch (err) {
        setError(describeError(err));
        setStatus("");
      } finally { setBusy(""); }
    } else {
      // Local demo purchase (no wallet / not mining on-chain yet).
      if (coins < rig.cost) { setError(`Need ${fmt(rig.cost)} coins for a ${rig.name} — keep tapping!`); return; }
      setError("");
      setCoins((c) => c - rig.cost);
      setHash((h) => h + rig.power);
      setOwned((o) => o.map((n, i) => (i === tier ? n + 1 : n)));
      setStatus(`${rig.glyph} ${rig.name} added (local demo). Connect a wallet and start mining to make purchases real and encrypted.`);
    }
  }

  async function decryptVault() {
    setError(""); setBusy("decrypt");
    setStatus("Sign in your wallet to user-decrypt your own vault — only you can do this for your handles…");
    try {
      const fresh = await fetchMiner(account);
      setMiner(fresh);
      const signer = await getSigner();
      const sign = (domain: never, types: never, value: never) =>
        signer.signTypedData(domain, types, value);
      // ACL grants can lag a few seconds behind a tx; retry patiently.
      let result: Record<string, bigint> | null = null;
      let lastErr: unknown = null;
      for (let i = 0; i < 6 && !result; i++) {
        try {
          result = await userDecryptVault(
            MINER_ADDRESS, account,
            [fresh.balanceHandle, fresh.hashpowerHandle],
            sign as never,
          );
        } catch (err) {
          lastErr = err;
          if (i < 5) {
            setStatus("Vault ACL still propagating to the relayer — retrying in 5s…");
            await new Promise((r) => setTimeout(r, 5000));
          }
        }
      }
      if (!result) throw lastErr;
      const balance = result[fresh.balanceHandle] ?? 0n;
      const hashpower = result[fresh.hashpowerHandle] ?? 0n;
      setVault({ balance, hashpower });
      setCoins(Number(balance));
      setHash(Number(hashpower));
      setStatus(`🔓 Vault decrypted: ${balance.toLocaleString()} coins, ${hashpower.toLocaleString()} hashpower. Local estimate synced to reality.`);
    } catch (err) {
      setError(`Vault decrypt failed: ${describeError(err)}`);
      setStatus("");
    } finally { setBusy(""); }
  }

  async function cashOut() {
    const contract = await getMinerContract();
    if (!(await runTx("cashout", () => contract.cashOut()))) return;
    setStatus("Cash-out frozen. Now reveal the score: the KMS publicly decrypts only your final score handle…");
    await revealScore();
  }

  async function revealScore() {
    setError(""); setBusy("finalize");
    try {
      const fresh = await fetchMiner(account);
      setMiner(fresh);
      if (fresh.state !== 2) throw new Error("Not awaiting cash-out reveal yet.");
      setStatus("Asking the Zama KMS to publicly decrypt your final score (can take a while)…");
      let dec: Awaited<ReturnType<typeof publicDecryptHandles>> | null = null;
      let lastErr: unknown = null;
      for (let i = 0; i < 6 && !dec; i++) {
        try { dec = await publicDecryptHandles([fresh.scoreHandle]); }
        catch (err) {
          lastErr = err;
          if (i < 5) await new Promise((r) => setTimeout(r, 5000));
        }
      }
      if (!dec) throw lastErr;
      const score = Object.values(dec.clearValues)[0];
      setStatus("Score decrypted. Submitting the KMS proof on-chain to finalize…");
      const contract = await getMinerContract();
      const tx = await contract.finalizeCashOut(account, dec.abiEncodedClearValues, dec.decryptionProof);
      setTxHash(tx.hash);
      await tx.wait();
      setFinalScore(BigInt(score as never).toLocaleString());
      setStatus("🏆 Cash-out finalized on-chain with a verified KMS proof. Start a new mine whenever you're ready.");
      await refreshMiner(account);
    } catch (err) {
      setError(`Reveal failed: ${describeError(err)}`);
      setStatus("");
    } finally { setBusy(""); }
  }

  const milestone = [...MILESTONES].reverse().find((m) => coins >= m.at);
  const nextMilestone = MILESTONES.find((m) => coins < m.at);

  return (
    <>
      <header className="hero">
        <p className="eyebrow">Zama Protocol · FHEVM · Sepolia testnet</p>
        <h1>⛏️ Sealed Miner</h1>
        <p className="tagline">
          A confidential mining tycoon you play solo, instantly. Tap, buy rigs, grow your
          empire — while your real balance, hashpower, purchases and lucky-vein multiplier
          stay FHE-encrypted on-chain. Rivals see you're mining. They never see your strategy.
          Only your cash-out score is revealed.
        </p>
        <div className="walletbar">
          {account ? (
            <span className="pill ok">● {short(account)}{wrongNetwork ? " · wrong network" : " · Sepolia"}</span>
          ) : (
            <button className="primary" onClick={connect} disabled={busy !== ""}>
              {busy === "connect" ? "Connecting…" : "Connect wallet to mine on-chain"}
            </button>
          )}
          {account && wrongNetwork && (
            <button className="primary" onClick={() => void switchToSepolia().catch((e) => setError(describeError(e)))}>
              Switch to Sepolia
            </button>
          )}
          <span className="pill">Solo · no opponent needed</span>
          <span className="pill">Testnet only — no real funds</span>
        </div>
        {!hasWallet && (
          <p className="banner warn">
            No wallet detected — the idle game below is fully playable as a local demo.
            Install MetaMask and fund it with Sepolia test ETH to make your vault real and encrypted.
          </p>
        )}
        <p className="contractline">
          Miner contract{" "}
          <a href={`${SEPOLIA_EXPLORER}/address/${MINER_ADDRESS}`} target="_blank" rel="noreferrer">
            {short(MINER_ADDRESS)}
          </a>{" "}
          on Sepolia
        </p>
      </header>

      <section className="card mine">
        <div className="coinrow">
          <div>
            <div className="coinlabel">🪙 Coins <span className="estimate">(local estimate)</span></div>
            <div className="coinbalance">{fmt(coins)}</div>
            <div className="hint">
              ⚡ {fmt(hash)} hashpower · +{fmt(hash)}/sec local rate · {taps} taps
              {milestone ? ` · ${milestone.label}` : ""}
              {nextMilestone ? ` · next: ${nextMilestone.label} at ${fmt(nextMilestone.at)}` : ""}
            </div>
          </div>
          <div className="tapwrap">
            <button
              className="tapbtn"
              onClick={tap}
              aria-label="Tap to mine"
              key={shake}
            >
              ⛏️
              <span>Tap to mine</span>
            </button>
            {floaters.map((f) => (
              <span key={f.id} className="floater" style={{ left: `${f.x}%` }}>{f.text}</span>
            ))}
          </div>
        </div>
        <div className="progress" aria-hidden="true">
          <div
            className="progressbar"
            style={{
              width: nextMilestone
                ? `${Math.min(100, (coins / nextMilestone.at) * 100)}%`
                : "100%",
            }}
          />
        </div>
        <p className="hint">
          Taps and the ticking counter are a local estimate for instant fun — they don't mint
          on-chain coins. Your real yield comes from encrypted hashpower × time × your secret
          vein multiplier (1x–4x, unknown even to you) when you claim on-chain.
        </p>
      </section>

      <section className="card">
        <h2>🛒 Rig shop {mining ? "(purchases encrypted on-chain)" : "(local demo until you start mining)"}</h2>
        <div className="rigs">
          {RIGS.map((rig) => (
            <div key={rig.tier} className="rig">
              <div className="rigglyph">{rig.glyph}</div>
              <div className="rigmain">
                <strong>{rig.name}</strong>
                <span className="hint">{rig.blurb}</span>
                <span className="hint">+{fmt(rig.power)} hashpower · owned (local): {owned[rig.tier]}</span>
              </div>
              <button
                className="primary"
                onClick={() => void buyRig(rig.tier)}
                disabled={busy !== "" || coins < rig.cost}
              >
                {busy === "buy" ? "Sealing…" : `Buy · ${fmt(rig.cost)} 🪙`}
              </button>
            </div>
          ))}
        </div>
        <p className="hint">
          On-chain, the tier you buy is FHE-encrypted in your browser and the affordability
          check happens on ciphertext — if you can't afford it, nothing changes and nobody
          can tell. Your rivals can't copy a strategy they can't see.
        </p>
      </section>

      <section className="card">
        <h2>🔐 Encrypted vault (on-chain)</h2>
        {!account ? (
          <p className="hint">
            Connect a wallet to start your sealed mine: 200 starter coins and 10 hashpower,
            encrypted, plus a secret lucky vein. One wallet is all you need.
          </p>
        ) : (
          <>
            <p className="hint">
              State: <strong>{miner ? MINER_STATES[miner.state] : "loading…"}</strong>
              {vault && (
                <> · last decrypted vault: <strong>{vault.balance.toLocaleString()} coins</strong>,{" "}
                <strong>{vault.hashpower.toLocaleString()} hashpower</strong></>
              )}
              {miner && miner.state === 3 && miner.finalScore > 0n && (
                <> · final score: <strong>{miner.finalScore.toLocaleString()}</strong></>
              )}
            </p>
            <div className="row">
              {(miner?.state === 0 || miner?.state === 3) && (
                <button className="primary big" onClick={() => void startMining()} disabled={!canTx || busy !== ""}>
                  {busy === "start" ? "Starting…" : miner?.state === 3 ? "⛏️ Start a new mine" : "⛏️ Start mining"}
                </button>
              )}
              {mining && (
                <>
                  <button className="primary big" onClick={() => void claimYield()} disabled={!canTx || busy !== ""}>
                    {busy === "claim" ? "Claiming…" : "Claim yield"}
                  </button>
                  <button className="big" onClick={() => void decryptVault()} disabled={!canTx || busy !== ""}>
                    {busy === "decrypt" ? "Decrypting…" : "🔓 Decrypt my vault"}
                  </button>
                  <button className="primary big alt" onClick={() => void cashOut()} disabled={!canTx || busy !== ""}>
                    {busy === "cashout" || busy === "finalize" ? "Cashing out…" : "🏆 Cash out & reveal score"}
                  </button>
                </>
              )}
              {awaiting && (
                <button className="primary big alt" onClick={() => void revealScore()} disabled={!canTx || busy !== ""}>
                  {busy === "finalize" ? "Revealing…" : "Reveal & finalize score"}
                </button>
              )}
            </div>
            {finalScore && (
              <p className="banner result">
                🏆 Final score <strong>{finalScore}</strong> — revealed and proof-verified on-chain.
                Your balance history, rig purchases and vein luck stay sealed forever.
              </p>
            )}
            <p className="hint">
              Suggested loop: start mining → buy a GPU Rig (150) → wait ~30s → claim yield →
              decrypt your vault → cash out. Each step is one Sepolia transaction.
            </p>
          </>
        )}
      </section>

      {(status || error || txHash) && (
        <section className="card slim" aria-live="polite">
          {status && <p className="status">{status}</p>}
          {error && <p className="error">⚠ {error}</p>}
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
          How it works: balance and hashpower are <code>euint64</code> handles only you can
          user-decrypt; the vein multiplier is rolled with <code>FHE.randEuint8</code> and
          ACL-ed to the contract alone; rig tiers are encrypted inputs; yield is computed
          homomorphically as hashpower × time × vein. Only the cash-out score is made
          publicly decryptable, and it is recorded only after the KMS proof verifies
          on-chain. Sepolia testnet only — never use a wallet holding real funds.
        </p>
      </footer>
    </>
  );
}

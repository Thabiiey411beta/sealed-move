import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  FLOORS,
  GOALS,
  PRESTIGE_MIN_RUN_COINS,
  SAVE_KEY,
  SHARE_BONUS,
  UPGRADES,
  advance,
  automatedRate,
  bottleneck,
  bulkCost,
  buyUnits,
  collectFloor,
  earn,
  elevatorCap,
  elevatorUpgradeCost,
  floorRate,
  fmt,
  maxAffordable,
  milestoneMult,
  multipliers,
  newGame,
  nextMilestone,
  offlineEarnings,
  prestige,
  prestigeShares,
  storageCap,
  tapValue,
  totalFloorRate,
  warehouseCap,
  warehouseUpgradeCost,
  type GameState,
} from "./game/engine";
import MineScene from "./game/MineScene";

const short = (a: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "—");

type Busy = "" | "connect" | "start" | "claim" | "buy" | "decrypt" | "cashout" | "finalize";
type Tab = "mine" | "managers" | "research" | "goals" | "vault";
type BuyQty = 1 | 10 | 100 | "max";

function clone(g: GameState): GameState {
  return {
    ...g,
    units: [...g.units],
    stored: [...g.stored],
    managers: [...g.managers],
    upgrades: [...g.upgrades],
    goalsClaimed: [...g.goalsClaimed],
  };
}

function loadSave(): { game: GameState; offline: { amount: number; hours: number } | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GameState;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.units)) {
        const game = { ...newGame(), ...parsed };
        const elapsed = (Date.now() - (parsed.lastSeenAt || Date.now())) / 1000;
        game.lastSeenAt = Date.now();
        if (elapsed > 120) {
          const { amount, cappedSec } = offlineEarnings(game, elapsed);
          if (amount >= 10) return { game, offline: { amount, hours: cappedSec / 3600 } };
        }
        return { game, offline: null };
      }
    }
    // migrate the old clicker save's coins, if any
    const legacy = Number(localStorage.getItem("sm-coins") ?? 0);
    const game = newGame();
    if (legacy > game.coins) game.coins = Math.floor(legacy);
    return { game, offline: null };
  } catch {
    return { game: newGame(), offline: null };
  }
}

interface Floater { id: number; x: number; text: string }

export default function MinerApp() {
  // ---- idle tycoon state ----
  const [initial] = useState(loadSave);
  const [game, setGame] = useState<GameState>(initial.game);
  const [offline, setOffline] = useState(initial.offline);
  const [tab, setTab] = useState<Tab>("mine");
  const [buyQty, setBuyQty] = useState<BuyQty>(1);
  const [toast, setToast] = useState("");
  const [burst, setBurst] = useState(0);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [confirmPrestige, setConfirmPrestige] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const gameRef = useRef(game);
  gameRef.current = game;
  const lastTick = useRef(Date.now());

  // game loop: real dt, 10 ticks/sec; production chain in engine.advance
  useEffect(() => {
    lastTick.current = Date.now();
    const iv = window.setInterval(() => {
      const now = Date.now();
      const dt = Math.min((now - lastTick.current) / 1000, 5);
      lastTick.current = now;
      setGame((g) => {
        const draft = clone(g);
        advance(draft, dt);
        draft.lastSeenAt = now;
        return draft;
      });
    }, 100);
    return () => window.clearInterval(iv);
  }, []);

  // autosave
  useEffect(() => {
    const save = () => {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ ...gameRef.current, lastSeenAt: Date.now() }));
      } catch { /* storage full/blocked: game continues in memory */ }
    };
    const iv = window.setInterval(save, 2000);
    window.addEventListener("beforeunload", save);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener("beforeunload", save);
      save();
    };
  }, []);

  const m = useMemo(() => multipliers(game), [game]);
  const rates = useMemo(() => FLOORS.map((_, i) => floorRate(game, i, m)), [game, m]);
  const autoRate = automatedRate(game, m);
  const totalRate = totalFloorRate(game, m);
  const bn = bottleneck(game, m);
  const sharesAvail = prestigeShares(game);
  const goalsReady = GOALS.filter((g) => !game.goalsClaimed.includes(g.id) && g.done(game)).length;

  const say = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? "" : t)), 4200);
  }, []);

  function mutate(fn: (draft: GameState) => void) {
    setGame((g) => {
      const draft = clone(g);
      fn(draft);
      return draft;
    });
  }

  function tap(e?: React.MouseEvent<HTMLButtonElement>) {
    const gain = tapValue(gameRef.current);
    mutate((d) => { earn(d, gain); d.taps += 1; });
    setBurst((b) => b + 1);
    if (e) {
      const rect = e.currentTarget.getBoundingClientRect();
      const id = Date.now() + Math.random();
      setFloaters((f) => [...f.slice(-7), {
        id, x: ((e.clientX - rect.left) / rect.width) * 100, text: `+${fmt(gain)}`,
      }]);
      window.setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 900);
    }
  }

  function collect(i: number) {
    const amount = gameRef.current.stored[i];
    if (amount < 1) {
      if (gameRef.current.units[i] === 0) say(`${FLOORS[i].name} isn't built yet — buy your first unit below.`);
      return;
    }
    mutate((d) => { collectFloor(d, i); });
    setBurst((b) => b + 1);
    say(`🪙 Collected ${fmt(amount)} coins from ${FLOORS[i].name}.`);
  }

  function qtyFor(i: number): number {
    if (buyQty === "max") return Math.max(1, maxAffordable(game, i));
    return buyQty;
  }

  function buyFloor(i: number) {
    const qty = qtyFor(i);
    const cost = bulkCost(gameRef.current, i, qty);
    if (gameRef.current.coins < cost) {
      say(`Need ${fmt(cost)} coins for ${qty}× ${FLOORS[i].name}.`);
      return;
    }
    mutate((d) => { buyUnits(d, i, qty); });
    const after = gameRef.current.units[i] + qty;
    const hit = [10, 25, 50, 100, 200, 400].find((t) => gameRef.current.units[i] < t && after >= t);
    say(hit
      ? `🎉 ${FLOORS[i].name} hit ${hit} units — output doubled (milestone x${milestoneMult(after)})!`
      : `${FLOORS[i].glyph} Bought ${qty}× ${FLOORS[i].name}.`);
  }

  function hireManager(i: number) {
    const def = FLOORS[i];
    if (gameRef.current.coins < def.managerCost) {
      say(`Need ${fmt(def.managerCost)} coins to hire ${def.managerName}.`);
      return;
    }
    mutate((d) => { d.coins -= def.managerCost; d.managers[i] = true; });
    say(`👷 ${def.managerName} (${def.managerTitle}) now hauls ${def.name} automatically — watch the elevator capacity.`);
  }

  function upgradeChain(kind: "elevator" | "warehouse") {
    const cost = kind === "elevator" ? elevatorUpgradeCost(gameRef.current) : warehouseUpgradeCost(gameRef.current);
    if (gameRef.current.coins < cost) {
      say(`Need ${fmt(cost)} coins for that upgrade.`);
      return;
    }
    mutate((d) => {
      d.coins -= cost;
      if (kind === "elevator") d.elevatorLevel += 1; else d.warehouseLevel += 1;
    });
    say(kind === "elevator" ? "🛗 Elevator upgraded — ore hauls faster." : "🏭 Warehouse upgraded — coins sell faster.");
  }

  function buyUpgrade(id: string) {
    const u = UPGRADES.find((x) => x.id === id);
    if (!u || gameRef.current.coins < u.cost) return;
    mutate((d) => { d.coins -= u.cost; d.upgrades.push(u.id); });
    say(`${u.glyph} Research complete: ${u.name} — ${u.blurb}`);
  }

  function claimGoal(id: string) {
    const g = GOALS.find((x) => x.id === id);
    if (!g) return;
    mutate((d) => { d.goalsClaimed.push(g.id); earn(d, g.reward); });
    setBurst((b) => b + 1);
    say(`🏅 Contract complete: ${g.label} — +${fmt(g.reward)} coins.`);
  }

  function doLocalPrestige() {
    let gained = 0;
    mutate((d) => { gained = prestige(d); });
    setConfirmPrestige(false);
    say(`📈 Cashed out for ${gained} Sealed Shares — permanent +${Math.round(gained * SHARE_BONUS * 100)}% production. New empire, faster.`);
  }

  const tutorial =
    game.units[0] === 0 ? "👋 Buy your first Hand Pick Crew below, then tap the mine to earn."
    : !game.managers[0] && game.coins < FLOORS[0].managerCost ? "⛏️ Your crew stores ore on the floor — tap the floor (or Collect) to haul it. Save 180 for manager Piet to automate it."
    : !game.managers[0] ? "👷 You can afford Piet! Hire him in Managers so Floor 1 hauls itself."
    : game.units[1] === 0 ? "🖥️ Next: unlock the GPU Rig Floor (420 coins). Each floor multiplies your income."
    : bn === "elevator" ? "⚠️ The elevator is your bottleneck — upgrade it in Managers or ore piles up."
    : bn === "warehouse" ? "⚠️ The warehouse is your bottleneck — upgrade it in Managers."
    : sharesAvail >= 20 ? `📈 You can cash out for ${sharesAvail} Sealed Shares (Goals tab) — prestige makes the next run much faster.`
    : "";

  // ---- encrypted vault (on-chain) state ----
  const [account, setAccount] = useState("");
  const [chainId, setChainId] = useState<number | null>(null);
  const [hasWallet] = useState(() => typeof window !== "undefined" && Boolean(window.ethereum));
  const [miner, setMiner] = useState<MinerState | null>(null);
  const [vault, setVault] = useState<{ balance: bigint; hashpower: bigint } | null>(null);
  const [busy, setBusy] = useState<Busy>("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState("");
  const [finalScore, setFinalScore] = useState("");

  const wrongNetwork = chainId !== null && chainId !== SEPOLIA_CHAIN_ID;
  const canTx = Boolean(account) && !wrongNetwork;
  const mining = miner?.state === 1;
  const awaiting = miner?.state === 2;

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
      setError("No injected wallet detected. The tycoon game is fully playable without one — install MetaMask for the encrypted vault.");
      return;
    }
    setBusy("connect");
    try {
      const accounts = (await window.ethereum.request({ method: "eth_requestAccounts" })) as string[];
      setAccount(accounts[0] ?? "");
      await refreshChain();
      const hex = (await window.ethereum.request({ method: "eth_chainId" })) as string;
      if (parseInt(hex, 16) !== SEPOLIA_CHAIN_ID) await switchToSepolia();
      setStatus("Wallet connected on Sepolia. Start your sealed mine in the Vault tab.");
      if (accounts[0]) await refreshMiner(accounts[0]);
    } catch (err) {
      setError(describeError(err));
    } finally { setBusy(""); }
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
    if (!mining || !canTx) return;
    setError(""); setBusy("buy");
    setStatus(`Encrypting your ${rig.name} purchase (FHE) — observers won't see the tier, or whether it succeeded…`);
    try {
      const { handle, inputProof } = await encryptTier(MINER_ADDRESS, account, tier);
      const contract = await getMinerContract();
      const tx = await contract.buyRig(handle, inputProof);
      setTxHash(tx.hash);
      await tx.wait();
      setStatus(`${rig.glyph} ${rig.name} purchase sealed on-chain — decrypt your vault to verify the real numbers.`);
      await refreshMiner(account);
    } catch (err) {
      setError(describeError(err));
      setStatus("");
    } finally { setBusy(""); }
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
      setStatus(`🔓 Vault decrypted: ${balance.toLocaleString()} coins, ${hashpower.toLocaleString()} hashpower. (On-chain vault is separate from your local tycoon coins.)`);
    } catch (err) {
      setError(`Vault decrypt failed: ${describeError(err)}`);
      setStatus("");
    } finally { setBusy(""); }
  }

  async function revealScore(): Promise<boolean> {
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
      setStatus("🏆 Cash-out finalized on-chain with a verified KMS proof.");
      await refreshMiner(account);
      return true;
    } catch (err) {
      setError(`Reveal failed: ${describeError(err)}`);
      setStatus("");
      return false;
    } finally { setBusy(""); }
  }

  async function cashOut() {
    const contract = await getMinerContract();
    if (!(await runTx("cashout", () => contract.cashOut()))) return;
    setStatus("Cash-out frozen. Revealing the score: the KMS publicly decrypts only your final score handle…");
    await revealScore();
  }

  /** Prestige tied to the on-chain cash-out when a sealed mine is running. */
  async function prestigeWithCashOut() {
    setConfirmPrestige(false);
    setTab("vault");
    const contract = await getMinerContract();
    if (!(await runTx("cashout", () => contract.cashOut()))) return;
    if (await revealScore()) doLocalPrestige();
  }

  return (
    <>
      <header className="hero compact">
        <p className="eyebrow">Zama Protocol · FHEVM · Sepolia testnet</p>
        <h1>⛏️ Sealed Miner</h1>
        <p className="tagline">
          A proper idle mining tycoon: build floors, hire managers, unclog the
          elevator, research, prestige — solo, instantly, no opponent. Your
          on-chain vault, hashpower, purchases and lucky vein stay
          FHE-encrypted; only your cash-out score is revealed.
        </p>
        <div className="walletbar">
          {account ? (
            <span className="pill ok">● {short(account)}{wrongNetwork ? " · wrong network" : " · Sepolia"}</span>
          ) : (
            <button className="primary" onClick={connect} disabled={busy !== ""}>
              {busy === "connect" ? "Connecting…" : "Connect wallet for encrypted vault"}
            </button>
          )}
          {account && wrongNetwork && (
            <button className="primary" onClick={() => void switchToSepolia().catch((e) => setError(describeError(e)))}>
              Switch to Sepolia
            </button>
          )}
          <span className="pill">Solo tycoon · plays offline too</span>
          <span className="pill">Testnet only — no real funds</span>
        </div>
      </header>

      <div className="hud" aria-live="polite">
        <div className="huditem">
          <span className="hudlabel">🪙 Coins</span>
          <strong className="hudcoins">{fmt(game.coins)}</strong>
        </div>
        <div className="huditem">
          <span className="hudlabel">Automated</span>
          <strong>{fmt(autoRate)}/sec</strong>
        </div>
        <div className="huditem">
          <span className="hudlabel">All floors</span>
          <strong>{fmt(totalRate)}/sec</strong>
        </div>
        <div className="huditem">
          <span className="hudlabel">📈 Sealed Shares</span>
          <strong>{fmt(game.shares)} <small>(+{Math.round(game.shares * SHARE_BONUS * 100)}%)</small></strong>
        </div>
      </div>

      <section className="card scenecard">
        <MineScene
          game={game}
          rates={rates}
          autoRate={autoRate}
          bottleneck={bn}
          onFloorTap={collect}
          onSurfaceTap={() => tap()}
          burst={burst}
        />
        <div className="scenerow">
          <div className="tapwrap">
            <button className="tapbtn small" onClick={tap} aria-label="Hand-mine">
              ⛏️<span>Hand-mine +{fmt(tapValue(game, m))}</span>
            </button>
            {floaters.map((f) => (
              <span key={f.id} className="floater" style={{ left: `${f.x}%` }}>{f.text}</span>
            ))}
          </div>
          <p className="hint grow">
            {tutorial || "Ore flows floor → elevator → warehouse → coins. Managers haul automatically; unmanaged floors wait for your tap. The chain's weakest link caps your income."}
          </p>
        </div>
        {toast && <p className="banner result" aria-live="polite">{toast}</p>}
      </section>

      <nav className="gametabs" aria-label="Tycoon panels">
        {([
          ["mine", "⛏️ Mine"],
          ["managers", "👷 Managers"],
          ["research", "🔬 Research"],
          ["goals", `🏅 Goals${goalsReady ? ` (${goalsReady})` : ""}`],
          ["vault", "🔐 Vault"],
        ] as [Tab, string][]).map(([id, label]) => (
          <button key={id} className={tab === id ? "gametab active" : "gametab"} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "mine" && (
        <section className="card">
          <div className="panelhead">
            <h2>Production floors</h2>
            <div className="qtytoggle" role="group" aria-label="Buy quantity">
              {([1, 10, 100, "max"] as BuyQty[]).map((q) => (
                <button key={String(q)} className={buyQty === q ? "qty active" : "qty"} onClick={() => setBuyQty(q)}>
                  {q === "max" ? "Max" : `x${q}`}
                </button>
              ))}
            </div>
          </div>
          <div className="floors">
            {FLOORS.map((def, i) => {
              const qty = qtyFor(i);
              const cost = bulkCost(game, i, qty);
              const next = nextMilestone(game.units[i]);
              const locked = game.units[i] === 0 && i > 0 && game.units[i - 1] === 0;
              return (
                <div key={def.id} className={`floorcard${locked ? " locked" : ""}`} style={{ borderLeftColor: def.color }}>
                  <div className="floorglyph">{locked ? "🔒" : def.glyph}</div>
                  <div className="floormain">
                    <strong>{def.name} {game.units[i] > 0 && <span className="units">×{game.units[i]}</span>}</strong>
                    <span className="hint">{def.blurb}</span>
                    <span className="hint">
                      {game.units[i] > 0
                        ? `${fmt(rates[i])}/sec · milestone x${milestoneMult(game.units[i])}${next ? ` · next x2 at ${next}` : ""} · stored ${fmt(game.stored[i])}/${fmt(storageCap(game, i, m))}`
                        : `${fmt(def.baseRate)}/sec each · first unit ${fmt(def.baseCost)} coins`}
                      {game.managers[i] ? ` · 👷 ${def.managerName} hauling` : game.units[i] > 0 ? " · no manager — collect by hand" : ""}
                    </span>
                    {next && game.units[i] > 0 && (
                      <div className="progress slimbar" aria-hidden="true">
                        <div className="progressbar" style={{ width: `${Math.min(100, (game.units[i] / next) * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="floorbtns">
                    <button className="primary" onClick={() => buyFloor(i)} disabled={game.coins < cost}>
                      Buy {qty > 1 ? `${qty} ` : ""}· {fmt(cost)} 🪙
                    </button>
                    {game.units[i] > 0 && game.stored[i] >= 1 && (
                      <button onClick={() => collect(i)}>Collect {fmt(game.stored[i])}</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="hint">
            Milestones double a floor's output at 10/25/50/100/200/400 units.
            Local tycoon coins are the game layer — your encrypted on-chain
            vault (Vault tab) is the sealed, provable score layer.
          </p>
        </section>
      )}

      {tab === "managers" && (
        <section className="card">
          <h2>👷 Managers & the haul chain</h2>
          <p className="hint">
            A manager hauls their floor's ore automatically through the
            elevator to the warehouse, where it sells as coins. The slowest
            link caps everything — right now that's your{" "}
            <strong>{bn === "floors" ? "floor production" : bn}</strong>.
          </p>
          <div className="floors">
            <div className="floorcard chain">
              <div className="floorglyph">🛗</div>
              <div className="floormain">
                <strong>Elevator — level {game.elevatorLevel}</strong>
                <span className="hint">Hauls up to {fmt(elevatorCap(game, m))}/sec from all managed floors.</span>
                {bn === "elevator" && <span className="warnline">⚠️ Bottleneck: managed floors produce more than the lift can carry.</span>}
              </div>
              <button className="primary" onClick={() => upgradeChain("elevator")} disabled={game.coins < elevatorUpgradeCost(game)}>
                Upgrade · {fmt(elevatorUpgradeCost(game))} 🪙
              </button>
            </div>
            <div className="floorcard chain">
              <div className="floorglyph">🏭</div>
              <div className="floormain">
                <strong>Warehouse — level {game.warehouseLevel}</strong>
                <span className="hint">Sells up to {fmt(warehouseCap(game, m))}/sec into coins.</span>
                {bn === "warehouse" && <span className="warnline">⚠️ Bottleneck: ore arrives faster than the warehouse sells it.</span>}
              </div>
              <button className="primary" onClick={() => upgradeChain("warehouse")} disabled={game.coins < warehouseUpgradeCost(game)}>
                Upgrade · {fmt(warehouseUpgradeCost(game))} 🪙
              </button>
            </div>
            {FLOORS.map((def, i) => (
              <div key={def.id} className="floorcard" style={{ borderLeftColor: def.color }}>
                <div className="floorglyph">{game.managers[i] ? "👷" : "🧑"}</div>
                <div className="floormain">
                  <strong>{def.managerName} — {def.managerTitle}</strong>
                  <span className="hint">
                    {def.name}: {game.managers[i]
                      ? `hauling automatically (${fmt(rates[i])}/sec before chain caps).`
                      : game.units[i] > 0
                        ? `hire to automate this floor's ${fmt(rates[i])}/sec.`
                        : "build this floor first."}
                  </span>
                </div>
                {game.managers[i] ? (
                  <span className="pill ok">Hired ✓</span>
                ) : (
                  <button
                    className="primary"
                    onClick={() => hireManager(i)}
                    disabled={game.units[i] === 0 || game.coins < def.managerCost}
                  >
                    Hire · {fmt(def.managerCost)} 🪙
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "research" && (
        <section className="card">
          <h2>🔬 Research & upgrades</h2>
          <div className="floors">
            {UPGRADES.map((u) => {
              const owned = game.upgrades.includes(u.id);
              const unlocked = u.unlocked(game);
              return (
                <div key={u.id} className={`floorcard${!unlocked && !owned ? " locked" : ""}`}>
                  <div className="floorglyph">{owned ? "✅" : unlocked ? u.glyph : "🔒"}</div>
                  <div className="floormain">
                    <strong>{u.name}</strong>
                    <span className="hint">{u.blurb}</span>
                    {!owned && <span className="hint">{unlocked ? "Unlocked — ready to research." : `Unlock: ${u.unlockLabel}`}</span>}
                  </div>
                  {owned ? (
                    <span className="pill ok">Done ✓</span>
                  ) : (
                    <button className="primary" onClick={() => buyUpgrade(u.id)} disabled={!unlocked || game.coins < u.cost}>
                      {fmt(u.cost)} 🪙
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="hint">Research resets on prestige — your Sealed Shares don't.</p>
        </section>
      )}

      {tab === "goals" && (
        <section className="card">
          <h2>🏅 Contracts & prestige</h2>
          <div className="prestigebox">
            <div className="floormain">
              <strong>📈 Cash out & restart (prestige)</strong>
              <span className="hint">
                This run: {fmt(game.runCoins)} coins earned · lifetime {fmt(game.lifetimeCoins)}.
                Cashing out now grants <strong>{sharesAvail} Sealed Shares</strong> (each +{SHARE_BONUS * 100}% production, permanent;
                you hold {fmt(game.shares)}). Floors, managers and research reset.
                {sharesAvail < 20 && ` Earn ${fmt(PRESTIGE_MIN_RUN_COINS)} this run for your first meaningful payout.`}
                {mining ? " Your sealed mine is running on-chain — prestige will cash it out and reveal its score first." : ""}
              </span>
            </div>
            <button
              className="primary big alt"
              onClick={() => setConfirmPrestige(true)}
              disabled={sharesAvail <= 0 || busy !== ""}
            >
              Cash out · +{sharesAvail} shares
            </button>
          </div>
          <div className="floors">
            {GOALS.map((g) => {
              const claimed = game.goalsClaimed.includes(g.id);
              const done = g.done(game);
              return (
                <div key={g.id} className="floorcard">
                  <div className="floorglyph">{claimed ? "✅" : done ? "🏅" : "📋"}</div>
                  <div className="floormain">
                    <strong>{g.label}</strong>
                    <span className="hint">Progress {g.progress(game)} · reward {fmt(g.reward)} coins</span>
                  </div>
                  {claimed ? (
                    <span className="pill ok">Claimed ✓</span>
                  ) : (
                    <button className="primary" onClick={() => claimGoal(g.id)} disabled={!done}>
                      Claim {fmt(g.reward)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="row">
            <button onClick={() => setConfirmReset(true)}>Reset save</button>
            <span className="hint">Save is automatic (this browser). Offline earnings accrue from your automated chain, capped at {m.offlineCapHours}h at {Math.round(m.offlineRate * 100)}% rate.</span>
          </div>
        </section>
      )}

      {tab === "vault" && (
        <section className="card">
          <h2>🔐 Encrypted vault (on-chain, Sepolia)</h2>
          <p className="hint">
            The tycoon above is the game; this is the sealed score layer.
            Balance and hashpower are FHE-encrypted — only you can decrypt
            them. Rig tiers are encrypted inputs, affordability is checked on
            ciphertext, and your lucky-vein multiplier (1x–4x) is unknown
            even to you. Contract{" "}
            <a href={`${SEPOLIA_EXPLORER}/address/${MINER_ADDRESS}`} target="_blank" rel="noreferrer">{short(MINER_ADDRESS)}</a>.
          </p>
          {!hasWallet && (
            <p className="banner warn">
              No wallet detected — the tycoon is fully playable as-is.
              Install MetaMask and fund it with Sepolia test ETH to make your vault real and encrypted.
            </p>
          )}
          {!account ? (
            <div className="row">
              <button className="primary big" onClick={connect} disabled={busy !== ""}>
                {busy === "connect" ? "Connecting…" : "Connect wallet"}
              </button>
              <span className="hint">One wallet, solo. Starter: 200 coins, 10 hashpower, secret vein.</span>
            </div>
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
                    {busy === "start" ? "Starting…" : miner?.state === 3 ? "⛏️ Start a new sealed mine" : "⛏️ Start sealed mine"}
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
              {mining && (
                <>
                  <h3>Encrypted rig purchases</h3>
                  <div className="floors">
                    {RIGS.map((rig) => (
                      <div key={rig.tier} className="floorcard">
                        <div className="floorglyph">{rig.glyph}</div>
                        <div className="floormain">
                          <strong>{rig.name}</strong>
                          <span className="hint">{rig.blurb} +{fmt(rig.power)} hashpower (encrypted).</span>
                        </div>
                        <button className="primary" onClick={() => void buyRig(rig.tier)} disabled={busy !== "" || !canTx}>
                          {busy === "buy" ? "Sealing…" : `Buy · ${fmt(rig.cost)} vault coins`}
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="hint">
                    Observers can't tell which tier you bought — or whether you
                    could afford it. Insufficient funds is a silent no-op on ciphertext.
                  </p>
                </>
              )}
              {finalScore && (
                <p className="banner result">
                  🏆 Final score <strong>{finalScore}</strong> — revealed and proof-verified on-chain.
                  Your balance history, rig purchases and vein luck stay sealed forever.
                </p>
              )}
            </>
          )}
        </section>
      )}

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

      {offline && (
        <div className="modalback" role="dialog" aria-modal="true" aria-label="Offline earnings">
          <div className="modal">
            <h2>🌙 While you were away…</h2>
            <p>
              Your managers kept the mine running for{" "}
              {offline.hours >= 1 ? `${offline.hours.toFixed(1)} hours` : `${Math.round(offline.hours * 60)} minutes`}{" "}
              (offline rate {Math.round(m.offlineRate * 100)}%, capped at {m.offlineCapHours}h).
            </p>
            <p className="offlineamount">+{fmt(offline.amount)} 🪙</p>
            <button
              className="primary big"
              onClick={() => {
                mutate((d) => earn(d, offline.amount));
                setOffline(null);
                setBurst((b) => b + 1);
              }}
            >
              Collect earnings
            </button>
          </div>
        </div>
      )}

      {confirmPrestige && (
        <div className="modalback" role="dialog" aria-modal="true" aria-label="Confirm prestige">
          <div className="modal">
            <h2>📈 Cash out & restart?</h2>
            <p>
              You gain <strong>{sharesAvail} Sealed Shares</strong> (permanent
              +{Math.round(sharesAvail * SHARE_BONUS * 100)}% production).
              Floors, managers, research and coins reset; shares, contracts
              and lifetime stats stay.
              {mining && " Your on-chain sealed mine cashes out first and its score is revealed with a KMS proof."}
            </p>
            <div className="row">
              <button
                className="primary big alt"
                onClick={() => (mining && canTx ? void prestigeWithCashOut() : doLocalPrestige())}
                disabled={busy !== ""}
              >
                Cash out now
              </button>
              <button className="big" onClick={() => setConfirmPrestige(false)}>Keep mining</button>
            </div>
          </div>
        </div>
      )}

      {confirmReset && (
        <div className="modalback" role="dialog" aria-modal="true" aria-label="Confirm reset">
          <div className="modal">
            <h2>Reset your save?</h2>
            <p>This wipes the local tycoon (coins, floors, shares) in this browser. Your on-chain vault is untouched.</p>
            <div className="row">
              <button
                className="primary big alt"
                onClick={() => {
                  setGame(newGame());
                  setConfirmReset(false);
                  say("Save reset. Fresh mine, fresh luck.");
                }}
              >
                Reset everything
              </button>
              <button className="big" onClick={() => setConfirmReset(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <footer>
        <p>
          How it works: the tycoon economy (floors, managers, elevator and
          warehouse bottlenecks, research, prestige, offline earnings) runs
          locally for instant play and saves in your browser. The sealed
          layer is on-chain: balance and hashpower are <code>euint64</code>{" "}
          handles only you can user-decrypt; the vein is rolled with{" "}
          <code>FHE.randEuint8</code> and ACL-ed to the contract alone; yield
          is hashpower × time × vein computed homomorphically; only the
          cash-out score is publicly decrypted, recorded after the KMS proof
          verifies. Sepolia testnet only — never use a wallet holding real funds.
        </p>
      </footer>
    </>
  );
}

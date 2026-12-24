// Sealed Miner — Base Sepolia frontend.
// PixiJS sprites (SVG-textured), GSAP motion, visual+kinetic+audio tap feedback.
// Demo mode simulates the economy locally and is labelled as such; with a
// wallet + deployed addresses in config.js it calls the real contracts.
(function () {
  const cfg = window.SEALED_MINER_CONFIG || {};
  // CDN failure must never break the game: fall back to instant tweens.
  if (!window.gsap) {
    const apply = (t, v) => {
      if (t && typeof t === "object") {
        for (const k in v) {
          if (["duration", "ease", "yoyo", "repeat", "stagger", "onUpdate", "onComplete"].includes(k)) continue;
          try { t[k] = v[k]; } catch (e) { /* read-only target */ }
        }
      }
      if (v.onUpdate) v.onUpdate();
      if (v.onComplete) v.onComplete();
    };
    window.gsap = { to: apply, fromTo: (t, _from, v) => apply(t, v) };
  }
  const RIGS = [
    { name: "GPU Rig", cost: 15, power: 25, color: "#2ee6a8" },
    { name: "ASIC Miner", cost: 75, power: 150, color: "#ffb020" },
    { name: "Mining Farm", cost: 400, power: 900, color: "#ff7a59" },
    { name: "Quantum Array", cost: 2000, power: 5000, color: "#b78cff" },
  ];
  const state = { ore: 20, hp: 10, pending: 0, streak: 0, rigs: [0, 0, 0, 0], wallet: null, lastTick: Date.now(),
    charges: 3, boostUntil: 0, boostRate: 0, soldToday: 0, chargeProgress: 0, producedToday: 0 };
  // Demo order book: simulated listings so the market UI can be tried
  // without a wallet. Clearly labelled in the UI; never real volume.
  const market = {
    demo: true, lastPrice: 1.70, nextId: 4,
    listings: [
      { id: 0, seller: "demo miner A", qty: 9, price: 1.78, mine: false, active: true },
      { id: 1, seller: "demo miner B", qty: 6, price: 1.85, mine: false, active: true },
      { id: 2, seller: "demo miner C", qty: 9, price: 1.92, mine: false, active: true },
      { id: 3, seller: "demo miner D", qty: 4, price: 1.98, mine: false, active: true },
    ],
    trades: [],
  };
  const $ = (id) => document.getElementById(id);
  const log = (msg) => { const el = $("log"); el.innerHTML = `<div>${msg}</div>` + el.innerHTML; };

  // ---------- audio (Web Audio, pitched per tap) ----------
  let audioCtx = null, pitchStep = 0;
  function blip(base = 440) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "triangle";
      o.frequency.value = base * Math.pow(2, (pitchStep++ % 8) / 12);
      g.gain.setValueAtTime(0.12, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + 0.2);
    } catch (e) { /* audio optional */ }
  }

  // ---------- PixiJS scene: sprite miners + rigs, no primitive entities ----------
  function svgTexture(svg) {
    return PIXI.Texture.from("data:image/svg+xml;utf8," + encodeURIComponent(svg));
  }
  const minerSvg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="20" r="11" fill="${c}"/><rect x="20" y="30" width="24" height="24" rx="6" fill="${c}" opacity="0.85"/><rect x="42" y="8" width="5" height="26" rx="2" fill="#e8eefc" transform="rotate(35 44 21)"/></svg>`;
  const rigSvg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="56"><rect x="4" y="8" width="64" height="40" rx="8" fill="#101c33" stroke="${c}" stroke-width="3"/><circle cx="22" cy="28" r="9" fill="none" stroke="${c}" stroke-width="3"/><circle cx="50" cy="28" r="9" fill="none" stroke="${c}" stroke-width="3"/></svg>`;
  const oreSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><polygon points="14,2 26,10 21,25 7,25 2,10" fill="#ffb020" stroke="#ffe1a0" stroke-width="2"/></svg>`;

  let app, miners = [], rigSprites = [];
  async function initScene() {
    if (!window.PIXI) { log("Graphics library unavailable — economy and marketplace still work."); return; }
    app = new PIXI.Application();
    await app.init({ resizeTo: $("stage"), backgroundAlpha: 0, antialias: true });
    $("stage").appendChild(app.canvas);
    const colors = ["#ffb020", "#2ee6a8", "#7ab8ff", "#ff7a59", "#b78cff"];
    for (let i = 0; i < 5; i++) {
      const s = new PIXI.Sprite(svgTexture(minerSvg(colors[i])));
      s.anchor.set(0.5);
      s.x = 70 + i * 90; s.y = 250;
      app.stage.addChild(s); miners.push(s);
      gsap.to(s, { y: 238, duration: 0.45 + i * 0.07, yoyo: true, repeat: -1, ease: "sine.inOut" });
      gsap.to(s, { rotation: 0.08, duration: 0.45 + i * 0.07, yoyo: true, repeat: -1, ease: "sine.inOut" });
    }
    RIGS.forEach((r, i) => {
      const s = new PIXI.Sprite(svgTexture(rigSvg(r.color)));
      s.anchor.set(0.5); s.x = 80 + i * 120; s.y = 90; s.alpha = 0.25;
      app.stage.addChild(s); rigSprites.push(s);
    });
  }

  function burst(x, y, text) {
    if (!app) return;
    // visual: ore particles + floating text; kinetic: miner squash
    for (let i = 0; i < 10; i++) {
      const p = new PIXI.Sprite(svgTexture(oreSvg));
      p.anchor.set(0.5); p.x = x; p.y = y; p.scale.set(0.5 + Math.random() * 0.6);
      app.stage.addChild(p);
      gsap.to(p, { x: x + (Math.random() - 0.5) * 180, y: y - 60 - Math.random() * 90, rotation: Math.random() * 4, alpha: 0, duration: 0.8, ease: "power2.out", onComplete: () => p.destroy() });
    }
    const el = document.createElement("div");
    el.className = "float"; el.textContent = text;
    el.style.left = x + "px"; el.style.top = y + "px";
    $("stage").appendChild(el);
    gsap.to(el, { y: -56, alpha: 0, duration: 0.9, ease: "power1.out", onComplete: () => el.remove() });
    const m = miners[Math.floor(Math.random() * miners.length)];
    gsap.fromTo(m.scale, { x: 1.18, y: 0.82 }, { x: 1, y: 1, duration: 0.35, ease: "elastic.out(1,0.5)" });
  }

  // ---------- economy (demo simulation mirrors contract math) ----------
  function render() {
    $("ore").textContent = Math.floor(state.ore).toLocaleString();
    $("hp").textContent = state.hp.toLocaleString();
    $("pending").textContent = state.pending.toFixed(2);
    $("streak").textContent = state.streak + " days";
    $("charges").textContent = state.charges;
    const boostLeft = Math.max(0, state.boostUntil - Date.now());
    $("boost").textContent = boostLeft > 0
      ? "+" + state.boostRate + "% · " + Math.ceil(boostLeft / 60000) + "m left" : "none";
    RIGS.forEach((r, i) => {
      const el = $("rig-" + i);
      if (el) el.querySelector("b").textContent = "x" + state.rigs[i];
      if (rigSprites[i]) rigSprites[i].alpha = state.rigs[i] > 0 ? 1 : 0.25;
    });
  }
  setInterval(() => {
    const now = Date.now();
    const secs = Math.min((now - state.lastTick) / 1000, 8 * 3600);
    state.lastTick = now;
    const boostMult = Date.now() < state.boostUntil ? 1 + state.boostRate / 100 : 1;
    state.pending += (state.hp * secs * boostMult) / 10000; // contract: effHP*sec/10000 SHARD (demo ignores diminishing tiers)
    render();
  }, 1000);

  function buildShop() {
    $("rigs").innerHTML = RIGS.map((r, i) => `
      <div class="rig" id="rig-${i}">
        <div>${r.name} <b>x0</b></div>
        <div class="mut">+${r.power} hashpower · ${r.cost.toLocaleString()} SHARD (2.5% fee: 40/30/20/10 creator/season/reserve/burn)</div>
        <div class="row"><button data-rig="${i}">Buy</button></div>
      </div>`).join("");
    document.querySelectorAll("[data-rig]").forEach((b) =>
      b.addEventListener("click", () => buyRig(Number(b.dataset.rig))));
  }

  async function buyRig(i) {
    const r = RIGS[i];
    if (state.wallet && cfg.game) return onchain("buyRig", i);
    if (state.ore < r.cost) { log("Not enough SHARD for " + r.name + " (demo)."); blip(180); return; }
    state.ore -= r.cost; state.rigs[i]++; state.hp += r.power;
    burst(120 + i * 120, 110, r.name + " online");
    blip(660);
    log(`Bought ${r.name} for ${r.cost} SHARD — fee ${(r.cost * 0.025).toFixed(3)} SHARD split 40/30/20/10, rest burned (demo).`);
    render();
  }

  $("tap").addEventListener("click", (e) => {
    const rect = $("stage").getBoundingClientRect();
    state.pending += state.hp / 1000; // local tap estimate only, never mints on-chain
    burst(rect.width / 2, 220, "+" + (state.hp / 1000).toFixed(3) + " SHARD");
    blip(520);
    render();
  });
  $("claim").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("claimYield");
    const paid = state.pending * 5 / 6; state.ore += paid; log("Claimed " + paid.toFixed(2) + " SHARD, " + (state.pending / 6).toFixed(2) + " to Deep Vein Reserve (demo).");
    produceDemoCharges(state.pending);
    state.pending = 0; blip(740); render();
  });
  $("checkin").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("checkIn");
    state.streak++; const reward = 0.5 * Math.min(state.streak, 30);
    produceDemoCharges(0, 1);
    state.ore += reward; log(`Check-in streak ${state.streak}: +${reward} SHARD (demo).`);
    blip(880); render();
  });
  $("cashout").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("cashOut");
    const vein = 1 + Math.floor(Math.random() * 4);
    const gross = state.pending * vein, fee = gross * 0.025;
    state.ore += gross - gross / 6 - fee; state.pending = 0;
    log(`Cashed out (demo): vein ${vein}x, +${(gross - gross / 6 - fee).toFixed(2)} SHARD after reserve cut + 2.5% fee. Score ${Math.floor(state.ore)} SHARD.`);
    burst(300, 160, vein + "x VEIN"); blip(990); render();
  });

  // ---------- Drill Charges (demo production mirrors contract caps) ----------
  function produceDemoCharges(grossShard, flat) {
    let earned = flat || 0;
    if (grossShard) {
      state.chargeProgress += grossShard;
      earned += Math.floor(state.chargeProgress / 10);
      state.chargeProgress %= 10;
    }
    earned = Math.min(earned, 9 - state.producedToday);
    if (earned > 0) {
      state.producedToday += earned; state.charges += earned;
      log("Produced " + earned + " Drill Charge(s) from mining activity (demo, " + state.producedToday + "/9 today).");
      gsap.fromTo("#charges", { scale: 1.5, color: "#2ee6a8" }, { scale: 1, color: "#e8eefc", duration: 0.6 });
    }
  }

  $("usecharge").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("useDrillCharge", 1);
    if (state.charges < 1) { log("No Drill Charges — mine, check in or buy them on the marketplace (demo)."); blip(180); return; }
    state.charges--; state.boostRate = 50;
    state.boostUntil = Math.max(Date.now(), state.boostUntil) + 3600_000;
    burst(300, 200, "+50% YIELD 1H"); blip(880);
    log("Burned 1 Drill Charge: +50% yield for 1 hour (demo). Season finale burns give +100%.");
    render(); renderMarket();
  });

  // ---------- Marketplace v2 UI ----------
  const fmtUsd = (n) => n.toFixed(2);
  function sortedAsks() {
    return market.listings.filter((l) => l.active && l.qty > 0)
      .sort((a, b) => a.price - b.price || a.id - b.id);
  }
  function animateNumber(el, to, suffix) {
    const from = parseFloat(el.dataset.v || "0");
    const obj = { v: from };
    gsap.to(obj, { v: to, duration: 0.7, ease: "power2.out",
      onUpdate: () => { el.textContent = fmtUsd(obj.v) + (suffix || ""); } });
    el.dataset.v = to;
  }
  function renderMarket(flashId) {
    const asks = sortedAsks();
    const maxQty = Math.max(1, ...asks.map((l) => l.qty));
    $("asks").innerHTML = asks.length ? asks.map((l) => `
      <tr class="${l.id === flashId ? "flash" : ""}">
        <td><span class="depth" style="width:${(l.qty / maxQty) * 100}%"></span><span class="price">${fmtUsd(l.price)}</span></td>
        <td>${l.qty}</td><td class="mut">${l.mine ? "you" : l.seller}</td>
        <td>${l.mine ? '<span class="mut">your listing</span>'
          : `<button data-take="${l.id}">Take 1</button> <button class="ghost" data-takeall="${l.id}">Take all</button>`}</td>
      </tr>`).join("")
      : '<tr><td colspan="4" class="mut">Book is empty — no listings. An honest empty book beats fake volume.</td></tr>';
    gsap.fromTo("#asks .depth", { scaleX: 0 }, { scaleX: 1, duration: 0.8, stagger: 0.06, ease: "power2.out" });
    document.querySelectorAll("[data-take]").forEach((b) =>
      b.addEventListener("click", () => takeListing(Number(b.dataset.take), 1)));
    document.querySelectorAll("[data-takeall]").forEach((b) =>
      b.addEventListener("click", () => {
        const l = market.listings.find((x) => x.id === Number(b.dataset.takeall));
        takeListing(l.id, Math.min(l.qty, 9));
      }));
    animateNumber($("m-last"), market.lastPrice);
    $("m-best").textContent = asks.length ? fmtUsd(asks[0].price) : "—";
    $("m-charges").textContent = state.charges;
    $("m-sold").textContent = state.soldToday;
    $("trades").innerHTML = market.trades.length
      ? market.trades.slice(0, 6).map((t) =>
          `<div>${t.qty} charge(s) @ ${fmtUsd(t.price)} USDC — ${t.side} · fee ${fmtUsd(t.qty * t.price * 0.025)} USDC (2.5%)</div>`).join("")
      : "No trades yet.";
    const mine = market.listings.filter((l) => l.mine);
    $("my-listings").innerHTML = mine.length ? mine.map((l) => `
      <tr><td class="price">${fmtUsd(l.price)}</td><td>${l.qty}</td>
      <td class="mut">${l.active && l.qty > 0 ? "active" : "closed"}</td>
      <td>${l.active && l.qty > 0 ? `<button class="ghost" data-cancel="${l.id}">Cancel</button>` : ""}</td></tr>`).join("")
      : '<tr><td colspan="4" class="mut">No listings yet — sell charges from the Sell tab.</td></tr>';
    document.querySelectorAll("[data-cancel]").forEach((b) =>
      b.addEventListener("click", () => cancelListing(Number(b.dataset.cancel))));
  }
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("on", x === t));
    ["buy", "sell", "mine"].forEach((name) => {
      const el = $("tab-" + name);
      el.style.display = name === t.dataset.tab ? "" : "none";
      if (name === t.dataset.tab) gsap.fromTo(el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 });
    });
    blip(600);
  }));

  async function takeListing(id, qty) {
    if (state.wallet && cfg.chargeMarketplace) return onchainMarket("buy", id, qty);
    const l = market.listings.find((x) => x.id === id);
    if (!l || !l.active || qty > l.qty) return;
    l.qty -= qty; if (l.qty === 0) l.active = false;
    state.charges += qty; market.lastPrice = l.price;
    market.trades.unshift({ qty, price: l.price, side: "you bought" });
    burst(300, 180, "+" + qty + " CHARGE"); blip(760);
    log("Bought " + qty + " Drill Charge(s) @ " + fmtUsd(l.price) + " USDC (demo book, no real trade).");
    render(); renderMarket(id);
  }
  async function cancelListing(id) {
    if (state.wallet && cfg.chargeMarketplace) return onchainMarket("cancel", id);
    const l = market.listings.find((x) => x.id === id);
    if (!l || !l.active) return;
    state.charges += l.qty; l.qty = 0; l.active = false;
    log("Listing cancelled, charges returned (demo)."); blip(520);
    render(); renderMarket();
  }
  $("list-btn").addEventListener("click", async () => {
    const qty = Math.floor(Number($("sell-qty").value));
    const price = Number($("sell-price").value);
    if (!(qty >= 1) || !(price > 0)) { log("Enter a quantity and a price above zero."); blip(180); return; }
    if (state.wallet && cfg.chargeMarketplace) return onchainMarket("list", qty, price);
    if (qty > state.charges) { log("Not enough Drill Charges to list (demo)."); blip(180); return; }
    state.charges -= qty;
    market.listings.push({ id: market.nextId++, seller: "you", qty, price, mine: true, active: true });
    log("Listed " + qty + " charge(s) @ " + fmtUsd(price) + " USDC, free (demo). You keep 97.5% of sales, max 9 sold/day.");
    blip(700); render(); renderMarket();
  });

  // ---------- wallet / on-chain ----------
  const GAME_ABI = [
    "function startMining(bytes32 veinCommit, address inviter)",
    "function claimYield()", "function buyRig(uint8 tier)",
    "function cashOut(bytes32 salt)", "function checkIn()",
    "function getMiner(address) view returns (uint8,uint256,uint256,uint256[4],uint8,uint256,uint256,uint256,address,uint32)",
    "function pendingYieldOf(address) view returns (uint256)",
    "function feeBps() view returns (uint256)",
    "function useDrillCharge(uint256 amount)",
    "function boostOf(address) view returns (uint64,uint32)",
  ];
  const CHARGE_ABI = ["function balanceOf(address) view returns (uint256)"];
  const CMKT_ABI = [
    "function listingCount() view returns (uint256)",
    "function listings(uint256) view returns (address,uint256,uint256,uint64,bool)",
    "function listCharges(uint256 qty, uint256 pricePerCharge) returns (uint256)",
    "function buyListing(uint256 id, uint256 qty, uint256 maxTotalSpend)",
    "function cancelListing(uint256 id)",
    "function soldTodayOf(address) view returns (uint256)",
    "event ChargeTrade(uint256 indexed id, address indexed buyer, address indexed seller, uint256 qty, uint256 pricePerCharge, uint256 total, uint256 fee)",
  ];
  const SHARD_ABI = ["function balanceOf(address) view returns (uint256)", "function approve(address,uint256) returns (bool)"];
  let signer = null;

  $("connect").addEventListener("click", async () => {
    if (!window.ethereum) { log("No wallet found — staying in demo mode."); return; }
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("wallet_switchEthereumChain", [{ chainId: "0x14a34" }]).catch(async () => {
        await provider.send("wallet_addEthereumChain", [{
          chainId: "0x14a34", chainName: "Base Sepolia",
          rpcUrls: ["https://sepolia.base.org"],
          nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          blockExplorerUrls: ["https://sepolia.basescan.org"],
        }]);
      });
      signer = await provider.getSigner();
      state.wallet = await signer.getAddress();
      $("mode").textContent = cfg.game ? "Base Sepolia — " + state.wallet.slice(0, 6) + "…" : "Wallet connected — contracts not deployed yet, demo economy";
      $("connect").textContent = "Connected";
      log("Wallet connected on Base Sepolia (testnet).");
      if (cfg.game) await refreshOnchain();
      if (cfg.chargeMarketplace) await refreshMarketOnchain();
    } catch (e) { log("Wallet connect failed: " + (e.message || e)); }
  });

  async function refreshOnchain() {
    const game = new ethers.Contract(cfg.game, GAME_ABI, signer);
    const ore = new ethers.Contract(cfg.shard, SHARD_ABI, signer);
    const m = await game.getMiner(state.wallet);
    state.hp = Number(m[1]); state.rigs = m[3].map(Number); state.streak = Number(m[9]);
    state.ore = Number(ethers.formatEther(await ore.balanceOf(state.wallet)));
    state.pending = Number(ethers.formatEther(await game.pendingYieldOf(state.wallet)));
    render();
  }

  async function onchain(action, arg) {
    try {
      const game = new ethers.Contract(cfg.game, GAME_ABI, signer);
      const ore = new ethers.Contract(cfg.shard, SHARD_ABI, signer);
      let tx;
      if (action === "buyRig") {
        const cost = ethers.parseEther(String(RIGS[arg].cost));
        await (await ore.approve(cfg.game, cost)).wait();
        tx = await game.buyRig(arg);
      } else if (action === "useDrillCharge") {
        tx = await game.useDrillCharge(arg);
      } else if (action === "cashOut") {
        const salt = localStorage.getItem("sealed-miner-salt");
        if (!salt) { log("No vein salt saved in this browser — cash-out would forfeit the bonus. Start mining from this browser first."); return; }
        tx = await game.cashOut(salt);
      } else {
        tx = await game[action]();
      }
      log(action + " sent: " + tx.hash);
      await tx.wait();
      log(action + " confirmed on Base Sepolia.");
      blip(760);
      await refreshOnchain();
    } catch (e) { log(action + " failed: " + (e.shortMessage || e.message || e)); blip(180); }
  }

  async function refreshMarketOnchain() {
    if (!cfg.chargeMarketplace || !signer) return;
    const cmkt = new ethers.Contract(cfg.chargeMarketplace, CMKT_ABI, signer);
    const charge = new ethers.Contract(cfg.charge, CHARGE_ABI, signer);
    const count = Number(await cmkt.listingCount());
    market.listings = [];
    for (let i = 0; i < count; i++) {
      const l = await cmkt.listings(i);
      market.listings.push({ id: i, seller: l[0].slice(0, 6) + "…", qty: Number(l[1]),
        price: Number(ethers.formatUnits(l[2], cfg.stableDecimals || 6)),
        mine: l[0].toLowerCase() === state.wallet.toLowerCase(), active: l[4] });
    }
    const events = await cmkt.queryFilter(cmkt.filters.ChargeTrade(), -50000);
    market.trades = events.slice(-6).reverse().map((e) => ({
      qty: Number(e.args.qty),
      price: Number(ethers.formatUnits(e.args.pricePerCharge, cfg.stableDecimals || 6)),
      side: "on-chain trade",
    }));
    if (market.trades.length) market.lastPrice = market.trades[0].price;
    state.charges = Number(await charge.balanceOf(state.wallet));
    state.soldToday = Number(await cmkt.soldTodayOf(state.wallet));
    market.demo = false;
    $("market-mode").textContent = "Base Sepolia — test USDC, no real value";
    render(); renderMarket();
  }

  async function onchainMarket(action, a, b) {
    try {
      const cmkt = new ethers.Contract(cfg.chargeMarketplace, CMKT_ABI, signer);
      const stable = new ethers.Contract(cfg.stablecoin, SHARD_ABI, signer);
      const dec = cfg.stableDecimals || 6;
      let tx;
      if (action === "buy") {
        const l = market.listings.find((x) => x.id === a);
        const total = ethers.parseUnits(String(l.price * b), dec);
        await (await stable.approve(cfg.chargeMarketplace, total)).wait();
        tx = await cmkt.buyListing(a, b, total);
      } else if (action === "list") {
        tx = await cmkt.listCharges(a, ethers.parseUnits(String(b), dec));
      } else {
        tx = await cmkt.cancelListing(a);
      }
      log("Marketplace " + action + " sent: " + tx.hash);
      await tx.wait();
      log("Marketplace " + action + " confirmed on Base Sepolia.");
      blip(760);
      await refreshMarketOnchain();
    } catch (e) { log("Marketplace " + action + " failed: " + (e.shortMessage || e.message || e)); blip(180); }
  }

  buildShop();
  renderMarket();
  initScene().then(render);
  log(cfg.game ? "Contracts configured — connect wallet to play on Base Sepolia." : "Demo mode: contracts not deployed yet. Economy mirrors the on-chain math.");
})();

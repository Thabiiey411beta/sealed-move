// Sealed Miner — Base Sepolia frontend, upgraded 2027-01-01.
// Original pixel-art mine scene (assets/), PixiJS sprites + GSAP, phone-first
// game shell. Demo mode simulates economy locally and is labelled as such;
// wallet mode calls real Base Sepolia testnet contracts. CDN failure never
// blanks the game: fallback mine image + DOM feedback always work.
(function () {
  const cfg = window.SEALED_MINER_CONFIG || {};
  const ASSETS = window.SEALED_ASSETS || {};
  const assetSrc = (n) => ASSETS[n] || ("assets/" + n + ".png");
  document.querySelectorAll("[data-asset]").forEach((el) => { el.src = assetSrc(el.dataset.asset); });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!window.gsap) {
    const apply = (t, v) => {
      const targets = typeof t === "string" ? document.querySelectorAll(t) : [t];
      targets.forEach((el) => {
        if (el && typeof el === "object") for (const k in v) {
          if (["duration","ease","yoyo","repeat","stagger","onUpdate","onComplete"].includes(k)) continue;
          try { el[k] = v[k]; } catch (e) {}
        }
      });
      if (v.onUpdate) v.onUpdate();
      if (v.onComplete) v.onComplete();
    };
    window.gsap = { to: apply, fromTo: (t, _f, v) => apply(t, v) };
  }
  const RIGS = [
    { name: "GPU Rig", cost: 15, power: 25, color: "#2ee6a8", img: "rig0", blurb: "Second-hand cards, first real hash." },
    { name: "ASIC Miner", cost: 75, power: 150, color: "#ffb020", img: "rig1", blurb: "Purpose-built silicon, loud and proud." },
    { name: "Mining Farm", cost: 400, power: 900, color: "#ff7a59", img: "rig2", blurb: "A container of heat and hashpower." },
    { name: "Quantum Array", cost: 2000, power: 5000, color: "#b78cff", img: "rig3", blurb: "Sealed-grade compute. Probably." },
  ];
  const QUESTS = [
    { id: "claim", label: "Claim yield", reward: 1 },
    { id: "rig", label: "Buy a rig", reward: 1 },
    { id: "checkin", label: "Daily check-in", reward: 1 },
    { id: "trade", label: "Marketplace trade", reward: 1 },
  ];
  const state = { ore: 20, hp: 10, pending: 0, streak: 0, rigs: [0,0,0,0], wallet: null,
    lastTick: Date.now(), charges: 3, boostUntil: 0, boostRate: 0, soldToday: 0,
    chargeProgress: 0, producedToday: 0, pool: 0, reserve: 0, score: 0,
    questsDone: {}, questsClaimed: {}, combo: 0, comboAt: 0, taps: 0, started: false };
  const market = { demo: true, lastPrice: 1.70, nextId: 4,
    listings: [
      { id: 0, seller: "demo miner A", qty: 9, price: 1.78, mine: false, active: true },
      { id: 1, seller: "demo miner B", qty: 6, price: 1.85, mine: false, active: true },
      { id: 2, seller: "demo miner C", qty: 9, price: 1.92, mine: false, active: true },
      { id: 3, seller: "demo miner D", qty: 4, price: 1.98, mine: false, active: true },
    ], trades: [] };
  const $ = (id) => document.getElementById(id);
  const log = (msg) => { const el = $("log"); if (el) el.innerHTML = `<div>${msg}</div>` + el.innerHTML; };
  let toastTimer = null;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3400);
  }
  function ceremony(eyebrow, title, body) {
    $("cer-eyebrow").textContent = eyebrow; $("cer-title").textContent = title;
    $("cer-body").textContent = body; $("ceremony").classList.add("on");
    if (!reduced && window.gsap) gsap.fromTo(".cer-card", { scale: .8, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, ease: "back.out(1.6)" });
    fanfare();
  }
  $("cer-close").addEventListener("click", () => { $("ceremony").classList.remove("on"); blip(660); });

  // ---------- audio: pitched blips + fanfare ----------
  let audioCtx = null, pitchStep = 0;
  function tone(freq, dur, type, gain) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "triangle"; o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.1, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur + 0.02);
    } catch (e) {}
  }
  function blip(base) { tone((base || 440) * Math.pow(2, (pitchStep++ % 8) / 12), 0.18); }
  function fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, "triangle", 0.12), i * 110)); }

  // ---------- nav ----------
  document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("nav button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "view-" + b.dataset.view));
    blip(600); window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }));

  // ---------- live-count pill (demo ambience, labelled in log) ----------
  let liveMiners = 61;
  setInterval(() => {
    liveMiners = Math.max(38, Math.min(140, liveMiners + Math.round((Math.random() - 0.42) * 6)));
    $("live-count").textContent = liveMiners + " miners digging" + (state.wallet ? "" : " (demo)");
  }, 4000);

  // ---------- Pixi scene: layered pixel mine, ambient miners ----------
  let app = null, miners = [], rigSprites = [], tex = {}, world = null;
  const TUNNELS = [ // fractions of stage where miners stand
    [0.18,0.34],[0.42,0.32],[0.68,0.30],[0.86,0.32],[0.24,0.55],[0.52,0.53],[0.78,0.52],
    [0.16,0.76],[0.44,0.74],[0.70,0.75],[0.90,0.73],[0.34,0.92],[0.62,0.92]];
  async function initScene() {
    if (!window.PIXI) { log("Graphics library unavailable — mine image and full game still work."); return; }
    try {
      PIXI.TextureStyle.defaultOptions.scaleMode = "nearest";
      app = new PIXI.Application();
      await app.init({ resizeTo: $("stage"), backgroundAlpha: 0, antialias: false, roundPixels: true });
      $("stage").appendChild(app.canvas);
      const names = ["mine-bg","mine-far","miner","ore","charge","glow","rig0","rig1","rig2","rig3"];
      const loaded = await PIXI.Assets.load(names.map((n) => ({ alias: n, src: assetSrc(n) })));
      tex = loaded;
      world = new PIXI.Container(); app.stage.addChild(world);
      const W = () => app.screen.width, H = () => app.screen.height;
      const far = new PIXI.Sprite(tex["mine-far"]); far.anchor.set(0.5);
      const bg = new PIXI.Sprite(tex["mine-bg"]); bg.anchor.set(0.5);
      world.addChild(far, bg);
      const layout = () => {
        const s = Math.max(W() / 960, H() / 540) * 1.08;
        [far, bg].forEach((sp) => { sp.scale.set(s); sp.x = W() / 2; sp.y = H() / 2; });
        far.scale.set(s * 1.12); far.alpha = 0.55;
        const us = Math.max(0.42, Math.min(1.15, W() / 1050));
        miners.forEach((m, i) => { m.x = TUNNELS[i][0] * W(); m.y = TUNNELS[i][1] * H();
          m.userScale = (0.95 + (i % 3) * 0.22) * us;
          m.scale.set(Math.sign(m.scale.x || 1) * m.userScale, m.userScale); });
        rigSprites.forEach((r, i) => { r.x = (0.14 + i * 0.24) * W(); r.y = 0.97 * H(); r.scale.set(0.85 * us); });
      };
      const tints = [0xffffff, 0xffd9a0, 0xb8ffe2, 0xc9d8ff, 0xffc4b8, 0xe2ccff];
      TUNNELS.forEach(([fx, fy], i) => {
        const glow = new PIXI.Sprite(tex.glow); glow.anchor.set(0.5);
        glow.scale.set(1.6); glow.alpha = 0.5; glow.x = fx * 960; glow.y = fy * 540;
        const m = new PIXI.Sprite(tex.miner); m.anchor.set(0.5, 1);
        m.scale.set(0.95 + (i % 3) * 0.22); m.userScale = 0.95 + (i % 3) * 0.22; m.tint = tints[i % tints.length];
        if (i % 2) m.scale.x *= -1;
        world.addChild(glow, m); miners.push(m);
        if (!reduced) {
          gsap.to(m, { rotation: (i % 2 ? -1 : 1) * 0.14, duration: 0.38 + (i % 5) * 0.06, yoyo: true, repeat: -1, ease: "sine.inOut", delay: i * 0.09 });
          gsap.to(glow, { alpha: 0.28, duration: 0.5 + (i % 4) * 0.17, yoyo: true, repeat: -1, ease: "sine.inOut" });
        }
      });
      RIGS.forEach((r, i) => {
        const s = new PIXI.Sprite(tex["rig" + i]); s.anchor.set(0.5, 1); s.alpha = 0.3; s.scale.set(1.1);
        world.addChild(s); rigSprites.push(s);
      });
      // dust particles drifting
      if (!reduced) for (let i = 0; i < 26; i++) {
        const p = new PIXI.Sprite(tex.ore); p.anchor.set(0.5); p.scale.set(0.12); p.alpha = 0.5;
        p.x = Math.random() * 960; p.y = Math.random() * 540; world.addChild(p);
        gsap.to(p, { y: p.y - 30 - Math.random() * 50, x: p.x + (Math.random() - .5) * 40, alpha: 0,
          duration: 3 + Math.random() * 4, repeat: -1, delay: Math.random() * 3, ease: "sine.out" });
      }
      layout();
      app.renderer.on("resize", layout);
      if (!reduced) gsap.to(world, { x: -14, duration: 9, yoyo: true, repeat: -1, ease: "sine.inOut" });
      document.querySelector("#stage img.fallback").style.display = "none";
      document.querySelectorAll(".miner-dom").forEach((el) => el.remove());
      app.render(); window.__sceneReady = miners.length;
    } catch (e) { log("Mine scene fallback active — game fully playable."); app = null; }
  }

  function burst(x, y, text, big) {
    // DOM floating text always (works without Pixi)
    const el = document.createElement("div");
    el.className = "float"; el.textContent = text;
    el.style.left = x + "px"; el.style.top = y + "px"; el.style.fontSize = big ? "26px" : "16px";
    $("stage").appendChild(el);
    if (window.gsap && !reduced) gsap.to(el, { y: -64, alpha: 0, duration: 0.95, ease: "power1.out", onComplete: () => el.remove() });
    else setTimeout(() => el.remove(), 900);
    if (!app) return;
    const n = big ? 26 : 12;
    for (let i = 0; i < n; i++) {
      const p = new PIXI.Sprite(Math.random() < 0.25 ? tex.charge : tex.ore);
      p.anchor.set(0.5); p.x = x; p.y = y; p.scale.set(0.35 + Math.random() * 0.55);
      app.stage.addChild(p);
      gsap.to(p, { x: x + (Math.random() - .5) * (big ? 320 : 190), y: y - 50 - Math.random() * 110,
        rotation: Math.random() * 5, alpha: 0, duration: 0.85, ease: "power2.out", onComplete: () => p.destroy() });
    }
    const m = miners[Math.floor(Math.random() * miners.length)];
    if (m && !reduced) { const us = m.userScale || 1;
      gsap.fromTo(m.scale, { x: Math.sign(m.scale.x) * us * 1.25, y: us * 0.78 },
        { x: Math.sign(m.scale.x) * us, y: us, duration: 0.4, ease: "elastic.out(1,0.5)" }); }
    if (big && !reduced) gsap.fromTo(world, { x: -6 }, { x: 0, duration: 0.4, ease: "elastic.out(1,0.35)" });
  }
  function stageCenter() { const r = $("stage").getBoundingClientRect(); return [r.width / 2, r.height * 0.55]; }


  // ---------- render / economy ----------
  const shown = {};
  function countUp(id, val, fmt) {
    const el = $(id); if (!el) return;
    const from = shown[id] ?? val; shown[id] = val;
    if (reduced || Math.abs(val - from) < 0.005) { el.textContent = fmt(val); return; }
    const o = { v: from };
    gsap.to(o, { v: val, duration: 0.6, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); } });
  }
  function render() {
    countUp("ore", Math.floor(state.ore), (v) => Math.floor(v).toLocaleString());
    countUp("pending", state.pending, (v) => v.toFixed(2));
    $("hp").textContent = state.hp.toLocaleString();
    $("hash-pill").textContent = state.hp.toLocaleString() + " H/s";
    $("hp-note").textContent = state.rigs.some((r) => r > 0) ? "Rigs online" : "Base pickaxe";
    $("streak").textContent = state.streak + " days";
    $("charges").textContent = state.charges;
    $("charge-ring").style.setProperty("--p", Math.min(100, state.chargeProgress * 10));
    $("charge-note").textContent = state.producedToday + "/9 produced today · " + state.chargeProgress.toFixed(1) + "/10 SHARD to next";
    $("ore-bar").style.width = Math.min(100, state.ore / 4) + "%";
    $("pending-bar").style.width = Math.min(100, state.pending * 8) + "%";
    $("streak-bar").style.width = Math.min(100, state.streak / 30 * 100) + "%";
    const boostLeft = Math.max(0, state.boostUntil - Date.now());
    $("boost").textContent = boostLeft > 0 ? "+" + state.boostRate + "% · " + Math.ceil(boostLeft / 60000) + "m" : "none";
    $("pool").textContent = state.pool.toFixed(2) + " SHARD";
    $("reserve").textContent = state.reserve.toFixed(2) + " SHARD";
    $("score").textContent = Math.floor(state.score).toLocaleString();
    RIGS.forEach((r, i) => {
      const el = $("rig-" + i);
      if (el) {
        el.querySelector(".owned").textContent = "Owned x" + state.rigs[i];
        el.querySelector("button").disabled = state.ore < r.cost && !state.wallet;
      }
      if (rigSprites[i]) rigSprites[i].alpha = state.rigs[i] > 0 ? 1 : 0.3;
    });
    renderQuests(); renderLeaderboard();
  }
  setInterval(() => {
    const now = Date.now();
    const secs = Math.min((now - state.lastTick) / 1000, 8 * 3600);
    state.lastTick = now;
    const boostMult = now < state.boostUntil ? 1 + state.boostRate / 100 : 1;
    state.pending += (state.hp * secs * boostMult) / 10000;
    render();
  }, 1000);

  function feeSplit(amount) { // demo mirror of 2.5% fee 40/30/20/10
    const fee = amount * 0.025;
    state.pool += fee * 0.3; state.reserve += fee * 0.2;
    return fee;
  }
  function buildShop() {
    $("rigs").innerHTML = RIGS.map((r, i) => {
      const daily = r.power * 86400 / 10000 * 5 / 6;
      const roi = daily > 0 ? Math.ceil(r.cost / daily) : "—";
      return `<div class="rig" id="rig-${i}">
        <img src="${assetSrc(r.img)}" alt="${r.name}">
        <div style="flex:1"><h3>${r.name}</h3>
        <div class="mut">${r.blurb}</div>
        <div class="mut">+${r.power.toLocaleString()} hashpower · ${r.cost.toLocaleString()} SHARD · est. payback ${roi} days</div>
        <div class="owned">Owned x0</div></div>
        <button data-rig="${i}">Buy</button></div>`;
    }).join("");
    document.querySelectorAll("[data-rig]").forEach((b) =>
      b.addEventListener("click", () => buyRig(Number(b.dataset.rig))));
  }
  async function buyRig(i) {
    const r = RIGS[i];
    if (state.wallet && cfg.game) return onchain("buyRig", i);
    if (state.ore < r.cost) { toast("Not enough SHARD for " + r.name); blip(180); return; }
    state.ore -= r.cost; state.rigs[i]++; state.hp += r.power;
    const fee = feeSplit(r.cost);
    const [x, y] = stageCenter(); burst(x, y, r.name + " online", true); blip(660);
    toast(r.name + " online — +" + r.power + " hashpower");
    log(`Bought ${r.name} for ${r.cost} SHARD — fee ${fee.toFixed(3)} SHARD split 40/30/20/10 (demo).`);
    completeQuest("rig"); render();
  }

  // ---------- quests / leaderboard ----------
  function completeQuest(id) { if (!state.questsDone[id]) { state.questsDone[id] = true; renderQuests(); } }
  function renderQuests() {
    const html = QUESTS.map((q) => {
      const done = state.questsDone[q.id], claimed = state.questsClaimed[q.id];
      return `<div class="quest ${done ? "done" : ""}"><div>${q.label}<div class="mut">Reward ${q.reward} SHARD</div></div>
        ${claimed ? '<span class="st">Claimed</span>'
          : done ? `<button data-quest="${q.id}">Claim ${q.reward} SHARD</button>`
          : '<span class="st">Not yet</span>'}</div>`;
    }).join("");
    ["quests", "quests2"].forEach((id) => { if ($(id)) $(id).innerHTML = html; });
    document.querySelectorAll("[data-quest]").forEach((b) => b.addEventListener("click", () => {
      const q = QUESTS.find((x) => x.id === b.dataset.quest);
      if (state.questsClaimed[q.id]) return;
      state.questsClaimed[q.id] = true; state.ore += q.reward;
      const [x, y] = stageCenter(); burst(x, y, "+" + q.reward + " SHARD quest", true);
      toast("Quest claimed: +" + q.reward + " SHARD (demo)"); fanfare(); render();
    }));
  }
  const LB = [["vein_hunter", 4820], ["deep_digger_za", 3915], ["sealed_sam", 3102], ["hash_mama", 2644], ["quiet_pick", 1980]];
  function renderLeaderboard() {
    const rows = [...LB, ["you", Math.floor(state.score)]].sort((a, b) => b[1] - a[1]);
    $("leaderboard").innerHTML = rows.map(([n, s], i) =>
      `<div class="${n === "you" ? "you" : ""}"><span>#${i + 1} ${n}</span><span>${s.toLocaleString()}</span></div>`).join("");
  }

  // ---------- tap mining with combo ----------
  function dig(x, y) {
    const now = Date.now();
    state.combo = now - state.comboAt < 1400 ? Math.min(50, state.combo + 1) : 1;
    state.comboAt = now; state.taps++;
    const comboMult = 1 + Math.min(0.5, state.combo * 0.01);
    const gain = state.hp / 1000 * comboMult;
    state.pending += gain;
    burst(x, y, "+" + gain.toFixed(3) + " SHARD", state.combo > 0 && state.combo % 10 === 0);
    blip(500 + state.combo * 6);
    const c = $("combo");
    c.textContent = state.combo > 2 ? "COMBO x" + state.combo : "";
    c.style.opacity = state.combo > 2 ? 1 : 0;
    if (state.combo % 25 === 0) toast("Combo x" + state.combo + " — the rock is cracking");
    render();
  }
  $("stage").addEventListener("pointerdown", (e) => {
    const r = $("stage").getBoundingClientRect();
    dig(e.clientX - r.left, e.clientY - r.top);
  });
  $("tap").addEventListener("click", () => { const [x, y] = stageCenter(); dig(x, y); });

  $("claim").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("claimYield");
    if (state.pending <= 0) { toast("Nothing pending yet — dig first"); blip(180); return; }
    const paid = state.pending * 5 / 6;
    state.reserve += state.pending / 6; state.ore += paid;
    log("Claimed " + paid.toFixed(2) + " SHARD, " + (state.pending / 6).toFixed(2) + " to Deep Vein Reserve (demo).");
    produceDemoCharges(state.pending); state.pending = 0;
    const [x, y] = stageCenter(); burst(x, y, "+" + paid.toFixed(2) + " SHARD", true);
    ceremony("Yield claimed", "+" + paid.toFixed(2), "SHARD banked. One sixth fed the Deep Vein Reserve (demo).");
    completeQuest("claim"); render();
  });
  $("checkin").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("checkIn");
    state.streak++; const reward = 0.5 * Math.min(state.streak, 30);
    produceDemoCharges(0, 1); state.ore += reward;
    log(`Check-in streak ${state.streak}: +${reward} SHARD (demo).`);
    toast("Day " + state.streak + " streak — +" + reward + " SHARD"); fanfare();
    completeQuest("checkin"); render();
  });
  $("cashout").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("cashOut");
    if (state.pending <= 0) { toast("Dig some pending yield before cash-out"); blip(180); return; }
    const vein = 1 + Math.floor(Math.random() * 4);
    const gross = state.pending * vein, fee = feeSplit(gross);
    const net = gross - gross / 6 - fee;
    state.reserve += gross / 6; state.ore += net; state.score += net; state.pending = 0;
    log(`Cashed out (demo): vein ${vein}x, +${net.toFixed(2)} SHARD after reserve cut + 2.5% fee.`);
    const [x, y] = stageCenter(); burst(x, y, vein + "x VEIN", true);
    ceremony("Vein revealed", vein + "x", "+" + net.toFixed(2) + " SHARD after reserve cut and 2.5% fee (demo). Score " + Math.floor(state.score) + ".");
    render();
  });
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
      log("Produced " + earned + " Drill Charge(s) (" + state.producedToday + "/9 today, demo).");
      toast("+" + earned + " Drill Charge produced");
    }
  }
  $("usecharge").addEventListener("click", async () => {
    if (state.wallet && cfg.game) return onchain("useDrillCharge", 1);
    if (state.charges < 1) { toast("No Drill Charges — mine, check in or buy on Market"); blip(180); return; }
    state.charges--; state.boostRate = 50;
    state.boostUntil = Math.max(Date.now(), state.boostUntil) + 3600_000;
    const [x, y] = stageCenter(); burst(x, y, "+50% YIELD 1H", true); blip(880);
    log("Burned 1 Drill Charge: +50% yield for 1 hour (demo). Finale burns give +100%.");
    render(); renderMarket();
  });


  // ---------- marketplace ----------
  const fmtUsd = (n) => n.toFixed(2);
  function sortedAsks() {
    return market.listings.filter((l) => l.active && l.qty > 0).sort((a, b) => a.price - b.price || a.id - b.id);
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
    if (!reduced) gsap.fromTo("#asks .depth", { scaleX: 0 }, { scaleX: 1, duration: 0.8, stagger: 0.06, ease: "power2.out" });
    document.querySelectorAll("[data-take]").forEach((b) => b.addEventListener("click", () => takeListing(Number(b.dataset.take), 1)));
    document.querySelectorAll("[data-takeall]").forEach((b) => b.addEventListener("click", () => {
      const l = market.listings.find((x) => x.id === Number(b.dataset.takeall));
      takeListing(l.id, Math.min(l.qty, 9));
    }));
    countUp("m-last", market.lastPrice, (v) => fmtUsd(v));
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
      if (name === t.dataset.tab && !reduced) gsap.fromTo(el, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35 });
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
    toast("Bought " + qty + " Drill Charge(s) @ " + fmtUsd(l.price) + " USDC (demo)");
    blip(760); completeQuest("trade"); render(); renderMarket(id);
  }
  async function cancelListing(id) {
    if (state.wallet && cfg.chargeMarketplace) return onchainMarket("cancel", id);
    const l = market.listings.find((x) => x.id === id);
    if (!l || !l.active) return;
    state.charges += l.qty; l.qty = 0; l.active = false;
    toast("Listing cancelled, charges returned (demo)"); blip(520);
    render(); renderMarket();
  }
  $("list-btn").addEventListener("click", async () => {
    const qty = Math.floor(Number($("sell-qty").value));
    const price = Number($("sell-price").value);
    if (!(qty >= 1) || !(price > 0)) { toast("Enter a quantity and a price above zero"); blip(180); return; }
    if (state.wallet && cfg.chargeMarketplace) return onchainMarket("list", qty, price);
    if (qty > state.charges) { toast("Not enough Drill Charges to list (demo)"); blip(180); return; }
    state.charges -= qty;
    market.listings.push({ id: market.nextId++, seller: "you", qty, price, mine: true, active: true });
    toast("Listed " + qty + " charge(s) @ " + fmtUsd(price) + " USDC, free (demo)");
    blip(700); completeQuest("trade"); render(); renderMarket();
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
  const saltKey = () => "sealed-miner-salt-" + (state.wallet || "").toLowerCase();

  function setTxState(label, pending) {
    toast(pending ? label + " — waiting for Base Sepolia confirmation…" : label);
    document.querySelectorAll(".actions button").forEach((b) => { b.disabled = !!pending; });
  }
  $("connect").addEventListener("click", async () => {
    if (!window.ethereum) { toast("No wallet found — staying in demo mode"); log("No wallet found — demo mode."); return; }
    if (!window.ethers) { toast("Wallet library unavailable — demo mode"); return; }
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("wallet_switchEthereumChain", [{ chainId: "0x14a34" }]).catch(async () => {
        await provider.send("wallet_addEthereumChain", [{
          chainId: "0x14a34", chainName: "Base Sepolia", rpcUrls: ["https://sepolia.base.org"],
          nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          blockExplorerUrls: ["https://sepolia.basescan.org"],
        }]);
      });
      signer = await provider.getSigner();
      state.wallet = await signer.getAddress();
      $("mode").textContent = cfg.game ? "Testnet · " + state.wallet.slice(0, 6) + "…" + state.wallet.slice(-4) : "Wallet connected — demo economy";
      $("connect").textContent = "Connected";
      log("Wallet connected on Base Sepolia (testnet, no real value).");
      toast("Connected on Base Sepolia testnet");
      if (cfg.game) await refreshOnchain();
      if (cfg.chargeMarketplace) await refreshMarketOnchain();
    } catch (e) { log("Wallet connect failed: " + (e.message || e)); toast("Wallet connect failed"); }
  });

  async function refreshOnchain() {
    const game = new ethers.Contract(cfg.game, GAME_ABI, signer);
    const ore = new ethers.Contract(cfg.shard, SHARD_ABI, signer);
    const m = await game.getMiner(state.wallet);
    state.hp = Number(m[1]) || 10; state.rigs = m[3].map(Number); state.streak = Number(m[9]);
    state.started = Number(m[1]) > 0 || m[3].some((r) => Number(r) > 0);
    $("startmining").style.display = state.started ? "none" : "";
    state.ore = Number(ethers.formatEther(await ore.balanceOf(state.wallet)));
    state.pending = Number(ethers.formatEther(await game.pendingYieldOf(state.wallet)));
    try {
      const [until, rate] = await game.boostOf(state.wallet);
      state.boostUntil = Number(until) * 1000; state.boostRate = Number(rate);
    } catch (e) {}
    render();
  }

  // Seal the vein: generate salt, store it, commit keccak256(salt) on-chain.
  $("startmining").addEventListener("click", async () => {
    if (!state.wallet || !cfg.game) return;
    try {
      let salt = localStorage.getItem(saltKey());
      if (!salt) {
        salt = ethers.hexlify(ethers.randomBytes(32));
        localStorage.setItem(saltKey(), salt);
        localStorage.setItem("sealed-miner-salt", salt); // legacy key
      }
      const commit = ethers.keccak256(ethers.solidityPacked(["bytes32"], [salt]));
      const game = new ethers.Contract(cfg.game, GAME_ABI, signer);
      setTxState("Sealing your vein", true);
      const tx = await game.startMining(commit, ethers.ZeroAddress);
      log("startMining sent: " + tx.hash + " — salt saved in this browser only. Back it up; losing it forfeits the vein bonus.");
      await tx.wait();
      setTxState("Vein sealed on Base Sepolia", false);
      ceremony("Vein sealed", "1x–4x", "Your multiplier is committed on-chain and hidden until cash-out. Keep this browser's salt safe.");
      await refreshOnchain();
    } catch (e) {
      setTxState("Start mining failed", false);
      log("startMining failed: " + (e.shortMessage || e.message || e)); blip(180);
    }
  });

  async function onchain(action, arg) {
    try {
      const game = new ethers.Contract(cfg.game, GAME_ABI, signer);
      const ore = new ethers.Contract(cfg.shard, SHARD_ABI, signer);
      let tx;
      setTxState(action + " pending", true);
      if (action === "buyRig") {
        const cost = ethers.parseEther(String(RIGS[arg].cost));
        await (await ore.approve(cfg.game, cost)).wait();
        tx = await game.buyRig(arg);
      } else if (action === "useDrillCharge") {
        tx = await game.useDrillCharge(arg);
      } else if (action === "cashOut") {
        const salt = localStorage.getItem(saltKey()) || localStorage.getItem("sealed-miner-salt");
        if (!salt) {
          setTxState("No vein salt in this browser", false);
          log("No vein salt saved here — cash-out would revert. Use the browser that sealed the vein.");
          toast("No vein salt in this browser — cash-out blocked");
          return;
        }
        tx = await game.cashOut(salt);
      } else {
        tx = await game[action]();
      }
      log(action + " sent: " + tx.hash);
      await tx.wait();
      setTxState(action + " confirmed on Base Sepolia", false);
      log(action + " confirmed on Base Sepolia.");
      if (action === "cashOut") ceremony("Vein revealed", "On-chain", "Cash-out confirmed. Check your SHARD balance for the revealed multiplier.");
      if (action === "claimYield") completeQuest("claim");
      if (action === "checkIn") completeQuest("checkin");
      if (action === "buyRig") completeQuest("rig");
      fanfare();
      await refreshOnchain();
    } catch (e) {
      setTxState(action + " failed", false);
      log(action + " failed: " + (e.shortMessage || e.message || e)); blip(180);
    }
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
      setTxState("Marketplace " + action + " pending", true);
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
      setTxState("Marketplace " + action + " confirmed", false);
      completeQuest("trade"); fanfare();
      await refreshMarketOnchain();
    } catch (e) {
      setTxState("Marketplace " + action + " failed", false);
      log("Marketplace " + action + " failed: " + (e.shortMessage || e.message || e)); blip(180);
    }
  }

  buildShop();
  renderMarket();
  render();
  TUNNELS.slice(0, 10).forEach(([fx, fy], i) => {
    const im = document.createElement("img");
    im.src = assetSrc("miner"); im.alt = ""; im.className = "miner-dom";
    im.style.left = `calc(${fx * 100}% - 22px)`; im.style.top = `calc(${fy * 100}% - 44px)`;
    im.style.animationDelay = (i * 0.11) + "s";
    if (i % 2) im.style.transform = "scaleX(-1)";
    $("stage").appendChild(im);
  });
  initScene().then(render);
  log(cfg.game ? "Demo mode — tap the mine. Connect wallet for Base Sepolia testnet play." : "Demo mode: contracts not deployed yet.");
  window.__sealedMiner = { state, dig, render };
})();

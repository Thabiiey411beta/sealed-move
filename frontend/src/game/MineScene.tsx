import { useEffect, useRef } from "react";
import { Application, Assets, Container, Sprite, Text, TextStyle, type Texture } from "pixi.js";
import gsap from "gsap";
import { FLOORS, fmt, type GameState } from "./engine";

/**
 * The sealed shaft — PixiJS sprite scene (Newton's hard rule: no primitive
 * canvas-shape entities). Every entity is a preloaded Sprite from the
 * hand-authored masters in src/game/sprites-src (rasterized to
 * public/sprites), placed with anchors and tints; GSAP tweens drive miner
 * walk/bob/squash, elevator travel, cart sway, truck loop and beacon
 * pulse. Tap feedback: pooled coin/glow particles + floating text +
 * squash/micro-shake (audio lives in sfx.ts, fired by MinerApp).
 */
export interface SceneFeedback {
  n: number;
  kind: "tap" | "collect" | "buy" | "milestone" | "big";
  floor: number; // -1 = surface
  amount: number;
}

export interface SceneProps {
  game: GameState;
  rates: number[];
  autoRate: number;
  bottleneck: string;
  onFloorTap: (i: number) => void;
  onSurfaceTap: () => void;
  feedback: SceneFeedback;
}

const SPRITE_NAMES = [
  "sky", "warehouse", "truck", "headframe", "rock", "shaft", "elevator-car",
  "floor-pick", "floor-gpu", "floor-asic", "floor-solar", "floor-dc",
  "floor-quantum", "floor-orbital", "tunnel-locked", "cart",
  "miner-a", "miner-a2", "miner-b", "miner-b2", "miner-c", "miner-c2",
  "coin", "glow", "plate", "gauge-frame", "gauge-fill", "beacon",
] as const;

const FLOOR_SPRITES = ["floor-pick", "floor-gpu", "floor-asic", "floor-solar", "floor-dc", "floor-quantum", "floor-orbital"];
const MINER_SETS = [["miner-a", "miner-a2"], ["miner-b", "miner-b2"], ["miner-c", "miner-c2"]];

interface Particle { s: Sprite; vx: number; vy: number; life: number; spin: number }
interface Floater { t: Text; life: number }

export default function MineScene(props: SceneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const feedbackRef = useRef(props.feedback.n);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let destroyed = false;
    let app: Application | null = null;
    let rebuildTimer = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timeScale = reduced ? 0.18 : 1;

    const boot = async () => {
      await document.fonts.ready.catch(() => undefined);
      const textures: Record<string, Texture> = {};
      await Promise.all(SPRITE_NAMES.map(async (name) => {
        textures[name] = await Assets.load(`/sprites/${name}.png`);
      }));
      if (destroyed) return;

      app = new Application();
      await app.init({
        resizeTo: host,
        backgroundAlpha: 0,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      });
      if (destroyed) { app.destroy(true); return; }
      app.canvas.className = "minescene-canvas";
      app.canvas.setAttribute("role", "img");
      app.canvas.setAttribute("aria-label",
        "Animated mine: floors produce ore, the elevator hauls it to the warehouse. Tap a floor to collect its ore, tap the surface to hand-mine.");
      host.appendChild(app.canvas);
      (window as unknown as { __sealedMinerApp?: Application }).__sealedMinerApp = app;

      const stage = new Container();
      app.stage.addChild(stage);
      const fxLayer = new Container();
      const particles: Particle[] = [];
      const floaters: Floater[] = [];
      for (let i = 0; i < 90; i++) {
        const s = new Sprite(textures.coin);
        s.anchor.set(0.5);
        s.visible = false;
        fxLayer.addChild(s);
        particles.push({ s, vx: 0, vy: 0, life: 0, spin: 0 });
      }
      const floaterStyle = new TextStyle({
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 17,
        fontWeight: "700",
        fill: "#ffd968",
        stroke: { color: "#2a1c02", width: 4 },
      });
      for (let i = 0; i < 10; i++) {
        const t = new Text({ text: "", style: floaterStyle });
        t.anchor.set(0.5);
        t.visible = false;
        fxLayer.addChild(t);
        floaters.push({ t, life: 0 });
      }

      interface FloorNodes {
        label: Text;
        rate: Text;
        gaugeFill: Sprite;
        gaugeText: Text;
        backdrop: Sprite;
        miners: Container[];
        lastLabel: string;
        lastRate: string;
      }
      let floorNodes: FloorNodes[] = [];
      let layout = { W: 0, H: 0, surfaceH: 0, floorH: 0, shaftX: 0, shaftW: 0, tunnelX: 0, tunnelW: 0 };
      let signature = "";

      const makeSprite = (name: string, x: number, y: number, w: number, h: number, ax = 0.5, ay = 0.5) => {
        const s = new Sprite(textures[name]);
        s.anchor.set(ax, ay);
        s.position.set(x, y);
        s.width = w;
        s.height = h;
        return s;
      };

      const build = () => {
        if (!app || destroyed) return;
        const W = app.screen.width;
        const H = app.screen.height;
        if (W < 40 || H < 40) return;
        const p = propsRef.current;
        const g = p.game;
        const surfaceH = Math.max(78, H * 0.145);
        const floorH = (H - surfaceH) / FLOORS.length;
        const shaftX = Math.max(30, W * 0.085);
        const shaftW = Math.min(54, Math.max(38, W * 0.062));
        const tunnelX = shaftX + shaftW + 10;
        const tunnelW = W - tunnelX - 12;
        layout = { W, H, surfaceH, floorH, shaftX, shaftW, tunnelX, tunnelW };

        gsap.killTweensOf("*");
        stage.removeChildren().forEach((c) => c.destroy({ children: true }));
        floorNodes = [];

        /* surface */
        const sky = makeSprite("sky", W / 2, 0, Math.max(W, (surfaceH + 14) * (1600 / 220)), surfaceH + 14, 0.5, 0);
        sky.eventMode = "static";
        sky.cursor = "pointer";
        sky.on("pointerdown", () => propsRef.current.onSurfaceTap());
        stage.addChild(sky);

        const whW = Math.min(196, W * 0.4);
        const warehouse = makeSprite("warehouse", W - whW / 2 - Math.min(118, W * 0.22), surfaceH - 2, whW, whW * 0.605, 0.5, 1);
        stage.addChild(warehouse);
        const whGlow = makeSprite("glow", warehouse.x, surfaceH - whW * 0.3, whW * 1.7, whW * 0.95);
        whGlow.tint = 0xffbe5a;
        whGlow.alpha = 0.34;
        whGlow.blendMode = "add";
        stage.addChildAt(whGlow, stage.children.indexOf(warehouse));

        const truckW = Math.min(122, W * 0.24);
        const truck = makeSprite("truck", W - truckW / 2 - 6, surfaceH - 1, truckW, truckW * 0.56, 0.5, 1);
        stage.addChild(truck);
        gsap.to(truck, {
          x: truck.x - Math.min(26, W * 0.05), duration: 2.6, yoyo: true, repeat: -1,
          ease: "sine.inOut", timeScale,
        });
        gsap.to(truck.scale, {
          y: truck.scale.y * 0.985, duration: 0.16, yoyo: true, repeat: -1,
          ease: "sine.inOut", timeScale,
        });

        const apexX = shaftX + shaftW / 2;
        const headH = Math.min(surfaceH + 26, 118);
        const headframe = makeSprite("headframe", apexX, surfaceH - 2, headH * 0.733, headH, 0.5, 1);
        stage.addChild(headframe);
        const beacon = makeSprite("beacon", apexX, surfaceH - headH + 2, 26, 26);
        beacon.blendMode = "add";
        stage.addChild(beacon);
        gsap.to(beacon, { alpha: 0.25, duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut", timeScale });
        gsap.to(beacon.scale, {
          x: beacon.scale.x * 1.5, y: beacon.scale.y * 1.5,
          duration: 0.9, yoyo: true, repeat: -1, ease: "sine.inOut", timeScale,
        });

        /* underground */
        const rock = makeSprite("rock", W / 2, surfaceH, W, H - surfaceH, 0.5, 0);
        stage.addChild(rock);
        const shaft = makeSprite("shaft", shaftX + shaftW / 2, surfaceH - 8, shaftW + 16, H - surfaceH + 8, 0.5, 0);
        stage.addChild(shaft);

        /* floors */
        for (let i = 0; i < FLOORS.length; i++) {
          const def = FLOORS[i];
          const fy = surfaceH + i * floorH;
          const unlocked = g.units[i] > 0;
          const floorC = new Container();
          stage.addChild(floorC);

          const backdrop = makeSprite(
            unlocked ? FLOOR_SPRITES[i] : "tunnel-locked",
            tunnelX + tunnelW / 2, fy + floorH / 2, tunnelW, floorH - 7,
          );
          if (!unlocked) backdrop.tint = 0xb9c2d8;
          backdrop.eventMode = "static";
          backdrop.cursor = "pointer";
          backdrop.on("pointerdown", () => {
            gsap.fromTo(backdrop.scale,
              { x: backdrop.scale.x * 0.992, y: backdrop.scale.y * 0.94 },
              { x: backdrop.scale.x, y: backdrop.scale.y, duration: 0.42, ease: "elastic.out(1, 0.45)" });
            propsRef.current.onFloorTap(i);
          });
          floorC.addChild(backdrop);

          const miners: Container[] = [];
          if (unlocked) {
            // cart near shaft, gentle sway
            const cartW = Math.min(52, tunnelW * 0.13);
            const cart = makeSprite("cart", tunnelX + cartW / 2 + 8, fy + floorH - 6, cartW, cartW * 0.69, 0.5, 1);
            floorC.addChild(cart);
            gsap.to(cart, {
              x: cart.x + 7, rotation: 0.012, duration: 1.5 + i * 0.17,
              yoyo: true, repeat: -1, ease: "sine.inOut", timeScale,
            });

            const count = Math.min(5, 1 + Math.floor(Math.log10(g.units[i] + 1) * 2));
            const minerH = Math.min(46, floorH * 0.78);
            for (let mn = 0; mn < count; mn++) {
              const set = MINER_SETS[(mn + i) % MINER_SETS.length];
              const holder = new Container();
              const glowDisc = makeSprite("glow", 0, -minerH * 0.42, minerH * 1.5, minerH * 1.5);
              glowDisc.tint = parseInt(def.color.slice(1), 16);
              glowDisc.alpha = 0.3;
              glowDisc.blendMode = "add";
              holder.addChild(glowDisc);
              const body = makeSprite(set[0], 0, 0, minerH * 0.833, minerH, 0.5, 1);
              holder.addChild(body);
              const startX = tunnelX + tunnelW * (0.3 + mn * 0.09);
              const endX = tunnelX + tunnelW * (0.82 - mn * 0.04);
              holder.position.set(startX, fy + floorH - 5);
              floorC.addChild(holder);
              miners.push(holder);
              // walk: GSAP travel + bob + squash, pose swap on ticker phase
              const walkDur = (7.5 - Math.min(3, g.units[i] * 0.03)) * (1 + mn * 0.13);
              gsap.to(holder, {
                x: endX, duration: walkDur, yoyo: true, repeat: -1,
                ease: "sine.inOut", timeScale, delay: mn * 0.7,
                onRepeat: () => { holder.scale.x = -holder.scale.x; },
              });
              gsap.to(body, {
                y: -2.6, duration: 0.21, yoyo: true, repeat: -1,
                ease: "sine.inOut", timeScale, delay: mn * 0.09,
              });
              gsap.to(body.scale, {
                y: body.scale.y * 0.94, x: body.scale.x * 1.05,
                duration: 0.21, yoyo: true, repeat: -1,
                ease: "sine.inOut", timeScale, delay: mn * 0.09,
              });
              // two-frame walk cycle
              let pose = 0;
              const swap = () => {
                if (destroyed || !body.parent) return;
                pose = pose === 0 ? 1 : 0;
                body.texture = textures[set[pose]];
                gsap.delayedCall(0.24 / timeScale, swap);
              };
              gsap.delayedCall(0.24 / timeScale + mn * 0.05, swap);
            }
          }

          /* label plate + text */
          const plateW = Math.min(238, tunnelW - 96);
          const plate = makeSprite("plate", tunnelX + 6, fy + 7, plateW, 40, 0, 0);
          floorC.addChild(plate);
          const label = new Text({
            text: "",
            style: new TextStyle({
              fontFamily: "'Space Grotesk', sans-serif", fontSize: 12.5,
              fontWeight: "600", fill: unlocked ? "#f2f5ff" : "#aab4cd",
            }),
          });
          label.position.set(tunnelX + 15, fy + 11);
          floorC.addChild(label);
          const rate = new Text({
            text: "",
            style: new TextStyle({
              fontFamily: "'JetBrains Mono', monospace", fontSize: 10,
              fontWeight: "500", fill: unlocked ? "#c8d2eb" : "#f5c542",
            }),
          });
          rate.position.set(tunnelX + 15, fy + 28);
          floorC.addChild(rate);

          /* storage gauge */
          const gaugeW = Math.min(84, tunnelW * 0.2);
          const gaugeX = tunnelX + tunnelW - gaugeW - 11;
          const gaugeFrame = makeSprite("gauge-frame", gaugeX, fy + 12, gaugeW, 7, 0, 0);
          floorC.addChild(gaugeFrame);
          const gaugeFill = makeSprite("gauge-fill", gaugeX, fy + 12, gaugeW, 7, 0, 0);
          floorC.addChild(gaugeFill);
          const gaugeText = new Text({
            text: "",
            style: new TextStyle({
              fontFamily: "'JetBrains Mono', monospace", fontSize: 9.5,
              fontWeight: "500", fill: "#98a3bd",
            }),
          });
          gaugeText.anchor.set(1, 0);
          gaugeText.position.set(gaugeX + gaugeW, fy + 22);
          floorC.addChild(gaugeText);

          floorNodes.push({ label, rate, gaugeFill, gaugeText, backdrop, miners, lastLabel: "", lastRate: "" });
        }

        /* elevator car on GSAP travel */
        const deepest = Math.max(0, ...g.units.map((u, idx) => (u > 0 ? idx : 0)));
        const carH = Math.min(40, floorH * 0.72);
        const car = makeSprite("elevator-car", apexX, surfaceH - 4, shaftW - 6, carH, 0.5, 0);
        stage.addChild(car);
        const botY = surfaceH + floorH * (deepest + 0.94) - carH;
        gsap.to(car, {
          y: Math.max(surfaceH - 4, botY), duration: 3.4 + deepest * 0.55,
          yoyo: true, repeat: -1, ease: "sine.inOut", timeScale,
        });
        gsap.to(car.scale, {
          x: car.scale.x * 1.03, duration: 0.5, yoyo: true, repeat: -1,
          ease: "sine.inOut", timeScale,
        });

        /* depth fog + vignette via tinted glow sprites */
        const fog = makeSprite("glow", W / 2, H + H * 0.25, W * 1.9, H * 1.1);
        fog.tint = 0x05060c;
        fog.alpha = 0.5;
        stage.addChild(fog);

        stage.addChild(fxLayer);
        signature = `${W}x${H}|${g.units.map((u) => (u > 0 ? 1 : 0)).join("")}|${g.managers.map((m) => (m ? 1 : 0)).join("")}|${deepest}`;
      };

      const spawnBurst = (x: number, y: number, count: number, power = 1) => {
        let spawned = 0;
        for (const pt of particles) {
          if (spawned >= count) break;
          if (pt.life > 0) continue;
          pt.s.texture = textures[spawned % 3 === 2 ? "glow" : "coin"];
          pt.s.tint = spawned % 3 === 2 ? 0xf5c542 : 0xffffff;
          pt.s.blendMode = spawned % 3 === 2 ? "add" : "normal";
          const size = (spawned % 3 === 2 ? 30 : 15) * (0.7 + Math.random() * 0.7) * power;
          pt.s.width = size;
          pt.s.height = size;
          pt.s.position.set(x + (Math.random() - 0.5) * 36, y);
          pt.s.alpha = 1;
          pt.s.visible = true;
          pt.vx = (Math.random() - 0.5) * 170 * power;
          pt.vy = -(90 + Math.random() * 150) * power;
          pt.spin = (Math.random() - 0.5) * 9;
          pt.life = 1;
          spawned++;
        }
      };

      const spawnFloater = (x: number, y: number, text: string, color = "#ffd968", size = 17) => {
        const f = floaters.find((fl) => fl.life <= 0) ?? floaters[0];
        f.t.text = text;
        f.t.style.fontSize = size;
        f.t.style.fill = color;
        f.t.position.set(x, y);
        f.t.alpha = 1;
        f.t.visible = true;
        f.t.scale.set(0.7);
        f.life = 1;
        gsap.to(f.t.scale, { x: 1.08, y: 1.08, duration: 0.32, ease: "back.out(2.4)" });
      };

      const shake = (amount: number) => {
        gsap.fromTo(stage, { x: -amount }, {
          x: amount, duration: 0.045, repeat: 5, yoyo: true, ease: "none",
          onComplete: () => { stage.x = 0; stage.y = 0; },
        });
        gsap.fromTo(stage, { y: amount * 0.6 }, {
          y: -amount * 0.6, duration: 0.05, repeat: 5, yoyo: true, ease: "none",
        });
      };

      const handleFeedback = (fb: SceneFeedback) => {
        const { surfaceH, floorH, shaftX, shaftW, tunnelX, tunnelW, W } = layout;
        const apexX = shaftX + shaftW / 2;
        if (fb.kind === "tap") {
          spawnBurst(apexX, surfaceH - 16, 14, 0.9);
          spawnFloater(apexX + 44, surfaceH - 34, `+${fmt(fb.amount)}`);
        } else if (fb.floor >= 0) {
          const fy = surfaceH + fb.floor * floorH;
          const cx = tunnelX + tunnelW * 0.55;
          const big = fb.kind === "milestone" || fb.kind === "big";
          spawnBurst(cx, fy + floorH * 0.5, big ? 42 : 22, big ? 1.5 : 1.05);
          if (fb.amount > 0) {
            spawnFloater(cx, fy + 8, `+${fmt(fb.amount)}`, big ? "#e879f9" : "#ffd968", big ? 22 : 17);
          }
          const node = floorNodes[fb.floor];
          if (node) {
            gsap.fromTo(node.backdrop.scale,
              { x: node.backdrop.scale.x * 1.012, y: node.backdrop.scale.y * 0.93 },
              { x: node.backdrop.scale.x, y: node.backdrop.scale.y, duration: 0.55, ease: "elastic.out(1, 0.4)" });
            node.miners.forEach((m, idx) => {
              gsap.fromTo(m.scale, { y: 0.82 }, {
                y: 1, duration: 0.5, delay: idx * 0.05, ease: "elastic.out(1.2, 0.4)",
              });
            });
          }
          if (big) shake(4.5);
          else if (fb.kind === "collect" && fb.amount > 50000) shake(2.2);
        } else {
          spawnBurst(W / 2, surfaceH - 20, 30, 1.3);
          if (fb.amount > 0) spawnFloater(W / 2, surfaceH - 44, `+${fmt(fb.amount)}`, "#e879f9", 21);
          if (fb.kind === "big" || fb.kind === "milestone") shake(4.5);
        }
      };

      build();

      app.ticker.add((ticker) => {
        if (destroyed || !app) return;
        const dt = Math.min(ticker.deltaMS / 1000, 0.05);
        const p = propsRef.current;
        const g = p.game;

        // rebuild when structure changes (floor unlocked, manager hired, resize)
        const sig = `${app.screen.width}x${app.screen.height}|${g.units.map((u) => (u > 0 ? 1 : 0)).join("")}|${g.managers.map((m) => (m ? 1 : 0)).join("")}|${Math.max(0, ...g.units.map((u, idx) => (u > 0 ? idx : 0)))}`;
        if (sig !== signature) {
          window.clearTimeout(rebuildTimer);
          rebuildTimer = window.setTimeout(build, 60);
          signature = sig;
        }

        // feedback events from React actions
        if (p.feedback.n !== feedbackRef.current) {
          feedbackRef.current = p.feedback.n;
          handleFeedback(p.feedback);
        }

        // live labels + gauges
        for (let i = 0; i < FLOORS.length; i++) {
          const node = floorNodes[i];
          if (!node) continue;
          const def = FLOORS[i];
          const unlocked = g.units[i] > 0;
          const label = unlocked ? `${def.name}  x${g.units[i]}` : def.name;
          if (label !== node.lastLabel) { node.label.text = label; node.lastLabel = label; }
          const rate = unlocked
            ? `${fmt(p.rates[i])}/sec${g.managers[i] ? ` · ${def.managerName} hauling` : " · tap to collect"}`
            : `UNLOCK ${fmt(def.baseCost)}`;
          if (rate !== node.lastRate) { node.rate.text = rate; node.lastRate = rate; }
          const pct = unlocked ? Math.min(1, g.stored[i] / Math.max(50, p.rates[i] * 120)) : 0;
          node.gaugeFill.scale.x = Math.max(0.001, (Math.min(84, layout.tunnelW * 0.2) / 360) * pct);
          node.gaugeFill.tint = pct > 0.92 ? 0xff7a8a : 0xffffff;
          node.gaugeFill.visible = pct > 0.01;
          const gt = unlocked ? fmt(g.stored[i]) : "";
          if (node.gaugeText.text !== gt) node.gaugeText.text = gt;
        }

        // particles
        for (const pt of particles) {
          if (pt.life <= 0) continue;
          pt.s.x += pt.vx * dt;
          pt.s.y += pt.vy * dt;
          pt.vy += 330 * dt;
          pt.vx *= 0.985;
          pt.s.rotation += pt.spin * dt;
          pt.life -= dt / 1.05;
          pt.s.alpha = Math.max(pt.life, 0);
          if (pt.life <= 0) pt.s.visible = false;
        }
        // floaters rise + fade
        for (const f of floaters) {
          if (f.life <= 0) continue;
          f.t.y -= 44 * dt;
          f.life -= dt / 1.15;
          f.t.alpha = Math.max(Math.min(f.life * 1.6, 1), 0);
          if (f.life <= 0) f.t.visible = false;
        }
      });
    };

    void boot().catch((err) => {
      // scene failure must never break the game panels
      console.error("MineScene failed to boot", err);
    });

    return () => {
      destroyed = true;
      window.clearTimeout(rebuildTimer);
      gsap.killTweensOf("*");
      if (app) {
        app.destroy({ removeView: true }, { children: true });
        app = null;
      }
    };
  }, []);

  return <div ref={hostRef} className="minescene-host" />;
}

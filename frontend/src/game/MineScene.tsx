import { useEffect, useRef } from "react";
import { FLOORS, fmt, type GameState } from "./engine";

/**
 * Animated mine scene (canvas, no assets): surface warehouse + truck,
 * central elevator shaft with a moving car, one tunnel per production
 * floor with miners walking the seam, ore carts and coin particles.
 * Original drawing code — genre inspiration only.
 */
export interface SceneProps {
  game: GameState;
  rates: number[];
  autoRate: number;
  bottleneck: string;
  onFloorTap: (i: number) => void;
  onSurfaceTap: () => void;
  /** increment to spawn a coin burst at the surface */
  burst: number;
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number }

/** Fixed-size particle pool: zero allocation in the render loop. */
const PARTICLE_POOL_SIZE = 64;
function makeParticlePool(): Particle[] {
  return Array.from({ length: PARTICLE_POOL_SIZE }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
}

export default function MineScene(props: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const particles = useRef<Particle[]>(makeParticlePool());
  const lastBurst = useRef(props.burst);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const start = performance.now();
    let lastFrame = start;

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      // delta-time: frame-rate independent motion (clamped after tab-away)
      const dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      const p = propsRef.current;
      const g = p.game;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
        canvas.width = cssW * dpr;
        canvas.height = cssH * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = cssW;
      const H = cssH;
      const surfaceH = 64;
      const floorH = (H - surfaceH) / FLOORS.length;
      const shaftX = W * 0.16;
      const shaftW = 34;

      // sky + surface
      const sky = ctx.createLinearGradient(0, 0, 0, surfaceH);
      sky.addColorStop(0, "#1b2a5e");
      sky.addColorStop(1, "#3a4a8f");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, surfaceH);
      // stars
      ctx.fillStyle = "rgba(255,255,255,.7)";
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 137.5) % W);
        const sy = ((i * 53.3) % (surfaceH - 18));
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
      // ground strip
      ctx.fillStyle = "#2e7d4f";
      ctx.fillRect(0, surfaceH - 10, W, 10);
      // warehouse
      const whX = W * 0.55;
      ctx.fillStyle = "#8a5a33";
      ctx.fillRect(whX, surfaceH - 44, 92, 34);
      ctx.fillStyle = "#6e4525";
      ctx.beginPath();
      ctx.moveTo(whX - 6, surfaceH - 44);
      ctx.lineTo(whX + 46, surfaceH - 60);
      ctx.lineTo(whX + 98, surfaceH - 44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffd60a";
      ctx.font = "bold 10px system-ui";
      ctx.fillText("WAREHOUSE", whX + 12, surfaceH - 26);
      ctx.fillStyle = "#3b2a17";
      ctx.fillRect(whX + 34, surfaceH - 24, 24, 14);
      // truck (bobs, drives a little loop)
      const truckX = whX + 112 + Math.sin(t * 0.7) * 14;
      if (truckX + 52 < W) {
        ctx.fillStyle = "#c94f4f";
        ctx.fillRect(truckX, surfaceH - 30, 36, 16);
        ctx.fillStyle = "#a83e3e";
        ctx.fillRect(truckX + 36, surfaceH - 24, 14, 10);
        ctx.fillStyle = "#ffd60a";
        ctx.fillRect(truckX + 4, surfaceH - 36, 26, 7);
        ctx.fillStyle = "#141414";
        for (const wx of [truckX + 8, truckX + 40]) {
          ctx.beginPath(); ctx.arc(wx, surfaceH - 12, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
      // headframe over shaft
      ctx.strokeStyle = "#d8b36a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(shaftX - 6, surfaceH - 8);
      ctx.lineTo(shaftX + shaftW / 2, surfaceH - 52);
      ctx.lineTo(shaftX + shaftW + 6, surfaceH - 8);
      ctx.stroke();
      ctx.fillStyle = "#ffd60a";
      ctx.beginPath(); ctx.arc(shaftX + shaftW / 2, surfaceH - 52, 5, 0, Math.PI * 2); ctx.fill();
      // sign
      ctx.fillStyle = "#fff";
      ctx.font = "bold 11px system-ui";
      ctx.fillText("⛏ SEALED MINE", 10, 18);
      ctx.font = "10px system-ui";
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.fillText(`auto ${fmt(p.autoRate)}/sec${p.bottleneck === "elevator" || p.bottleneck === "warehouse" ? ` · ⚠ ${p.bottleneck}` : ""}`, 10, 32);

      // underground
      const dirt = ctx.createLinearGradient(0, surfaceH, 0, H);
      dirt.addColorStop(0, "#4a3520");
      dirt.addColorStop(1, "#241708");
      ctx.fillStyle = dirt;
      ctx.fillRect(0, surfaceH, W, H - surfaceH);
      // rock speckles
      ctx.fillStyle = "rgba(255,220,160,.14)";
      for (let i = 0; i < 90; i++) {
        const rx = (i * 211.3) % W;
        const ry = surfaceH + ((i * 97.7) % (H - surfaceH));
        ctx.fillRect(rx, ry, 3, 2);
      }

      // elevator shaft
      ctx.fillStyle = "#17100a";
      ctx.fillRect(shaftX, surfaceH, shaftW, H - surfaceH);
      ctx.strokeStyle = "rgba(216,179,106,.5)";
      ctx.lineWidth = 1;
      ctx.strokeRect(shaftX, surfaceH, shaftW, H - surfaceH);
      // elevator car: travels to deepest unlocked floor and back
      const deepest = Math.max(0, ...g.units.map((u, i) => (u > 0 ? i : 0)));
      const travel = surfaceH + floorH * (deepest + 0.5);
      const cycle = (t * 0.22) % 2;
      const carY = surfaceH + 6 + (cycle < 1 ? cycle : 2 - cycle) * (travel - surfaceH - 26);
      ctx.strokeStyle = "rgba(255,255,255,.35)";
      ctx.beginPath();
      ctx.moveTo(shaftX + shaftW / 2, surfaceH - 50);
      ctx.lineTo(shaftX + shaftW / 2, carY);
      ctx.stroke();
      ctx.fillStyle = "#5a4632";
      ctx.fillRect(shaftX + 3, carY, shaftW - 6, 20);
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(shaftX + 8, carY + 4, shaftW - 16, 7);
      ctx.fillStyle = "#2b1d0e";
      ctx.font = "bold 8px system-ui";
      ctx.fillText("LIFT", shaftX + 8, carY + 18);

      // floors
      for (let i = 0; i < FLOORS.length; i++) {
        const fy = surfaceH + i * floorH;
        const def = FLOORS[i];
        const unlocked = g.units[i] > 0;
        // tunnel
        ctx.fillStyle = unlocked ? "rgba(0,0,0,.42)" : "rgba(0,0,0,.62)";
        const tx = shaftX + shaftW + 8;
        ctx.fillRect(tx, fy + 6, W - tx - 10, floorH - 12);
        ctx.strokeStyle = unlocked ? def.color : "rgba(255,255,255,.14)";
        ctx.lineWidth = unlocked ? 1.6 : 1;
        ctx.strokeRect(tx, fy + 6, W - tx - 10, floorH - 12);
        // support beams
        ctx.fillStyle = "rgba(160,110,60,.8)";
        for (let b = 0; b < 4; b++) {
          const bx = tx + 14 + b * ((W - tx - 40) / 3);
          ctx.fillRect(bx, fy + 6, 4, floorH - 12);
        }
        // label
        ctx.font = "bold 11px system-ui";
        ctx.fillStyle = unlocked ? "#fff" : "rgba(255,255,255,.45)";
        ctx.fillText(
          unlocked ? `${def.glyph} ${def.name} ×${g.units[i]}` : `🔒 ${def.name} — ${fmt(def.baseCost)}`,
          tx + 8, fy + 20,
        );
        if (unlocked) {
          ctx.font = "10px system-ui";
          ctx.fillStyle = def.color;
          const storedPct = Math.min(1, g.stored[i] / Math.max(50, p.rates[i] * 120));
          ctx.fillText(
            `${fmt(p.rates[i])}/sec${g.managers[i] ? ` · 👷 ${def.managerName} hauling` : " · tap to collect"}`,
            tx + 30, fy + floorH - 8,
          );
          // storage bar
          ctx.fillStyle = "rgba(255,255,255,.16)";
          ctx.fillRect(W - 92, fy + 12, 72, 6);
          ctx.fillStyle = storedPct > 0.92 ? "#ff7a8a" : "#ffd60a";
          ctx.fillRect(W - 92, fy + 12, 72 * storedPct, 6);
          // miners walking the seam
          const miners = Math.min(5, 1 + Math.floor(Math.log10(g.units[i] + 1) * 2));
          for (let mn = 0; mn < miners; mn++) {
            const span = W - tx - 70;
            const phase = (t * (0.05 + mn * 0.013) + mn * 0.37 + i * 0.21) % 2;
            const mx = tx + 26 + (phase < 1 ? phase : 2 - phase) * span;
            const my = fy + floorH - 24 + Math.abs(Math.sin(t * 7 + mn * 2)) * -2;
            // body
            ctx.fillStyle = def.color;
            ctx.fillRect(mx - 3, my, 7, 10);
            // head + helmet
            ctx.fillStyle = "#f2c79b";
            ctx.beginPath(); ctx.arc(mx, my - 3, 3.4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffd60a";
            ctx.beginPath(); ctx.arc(mx, my - 4.5, 3.8, Math.PI, 0); ctx.fill();
            // pick swing for first miner
            if (mn === 0) {
              const swing = Math.sin(t * 6 + i) * 0.7;
              ctx.strokeStyle = "#d8d8d8";
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(mx + 4, my + 2);
              ctx.lineTo(mx + 4 + Math.cos(swing) * 9, my + 2 - Math.abs(Math.sin(swing)) * 8);
              ctx.stroke();
            }
            // ore sparkle
            if (Math.sin(t * 3 + mn * 5 + i * 9) > 0.92) {
              ctx.fillStyle = "#ffe45e";
              ctx.fillRect(mx + 8, my + 6, 2.4, 2.4);
            }
          }
          // ore cart near shaft
          ctx.fillStyle = "#6e4525";
          ctx.fillRect(tx + 4, fy + floorH - 20, 18, 10);
          ctx.fillStyle = "#ffd60a";
          ctx.fillRect(tx + 6, fy + floorH - 24, 14, 5);
        }
      }

      // coin burst particles
      if (p.burst !== lastBurst.current) {
        lastBurst.current = p.burst;
        let spawned = 0;
        for (const pt of particles.current) {
          if (spawned >= 14) break;
          if (pt.life > 0) continue; // reuse dead pool slots only
          pt.x = shaftX + shaftW / 2 + (Math.random() - 0.5) * 30;
          pt.y = surfaceH - 16;
          pt.vx = (Math.random() - 0.5) * 90;
          pt.vy = -60 - Math.random() * 90;
          pt.life = 1;
          spawned++;
        }
      }
      for (const pt of particles.current) {
        if (pt.life <= 0) continue;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 260 * dt;
        pt.life -= dt / 0.92;
        ctx.fillStyle = `rgba(255,214,10,${Math.max(pt.life, 0)})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(138,114,0,${Math.max(pt.life, 0)})`;
        ctx.font = "bold 5px system-ui";
        ctx.fillText("¢", pt.x - 1.6, pt.y + 1.8);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const surfaceH = 64;
    if (y < surfaceH) {
      propsRef.current.onSurfaceTap();
      return;
    }
    const floorH = (rect.height - surfaceH) / FLOORS.length;
    const i = Math.floor((y - surfaceH) / floorH);
    if (i >= 0 && i < FLOORS.length) propsRef.current.onFloorTap(i);
  };

  return (
    <canvas
      ref={canvasRef}
      className="minescene"
      onClick={handleClick}
      role="img"
      aria-label="Animated mine: floors produce ore, the elevator hauls it to the warehouse. Tap a floor to collect its ore, tap the surface to hand-mine."
    />
  );
}

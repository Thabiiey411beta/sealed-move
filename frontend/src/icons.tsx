import type { ReactElement } from "react";
/**
 * Hand-drawn inline SVG icon set for Sealed Miner. No emojis anywhere:
 * every glyph in the UI comes from here. Stroke icons on a 24 grid,
 * 1.8 stroke, round caps — one family, drawn for this game.
 */
interface IconProps {
  size?: number;
  className?: string;
}

function base(size: number, className?: string) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
}

export function PickIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4.5 4.5c4.6-2.3 10.4-2.3 15 0-1.9 1-3.6 2.3-5 4" />
      <path d="M19.5 4.5c-1 .5-2 1.2-2.9 2" opacity=".55" />
      <path d="M12.6 7.4 5.2 18.6a1.6 1.6 0 0 1-2.5-1.9L10.2 6" />
      <path d="M14.8 5.2c.9.6 1.7 1.4 2.3 2.3" opacity=".55" />
    </svg>
  );
}

export function ChipIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
      <rect x="10" y="10" width="4" height="4" rx="1" />
      <path d="M9 6V3.5M15 6V3.5M9 20.5V18M15 20.5V18M6 9H3.5M6 15H3.5M20.5 9H18M20.5 15H18" />
    </svg>
  );
}

export function AsicIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="3.5" y="7" width="17" height="10" rx="2" />
      <circle cx="8.5" cy="12" r="2.6" />
      <path d="M8.5 9.4v5.2M5.9 12h5.2M6.7 10.2l3.6 3.6M10.3 10.2l-3.6 3.6" opacity=".7" />
      <path d="M14.5 10h4M14.5 14h4" />
    </svg>
  );
}

export function SunIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 15.5 6.2 8h11.6L20 15.5Z" />
      <path d="M7.6 8 6.6 15.5M12 8v7.5M16.4 8l1 7.5M5.1 11.8h13.8" opacity=".65" />
      <path d="M12 15.5V19M8.5 20.5h7" />
    </svg>
  );
}

export function BuildingIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M5 20.5v-15A1.5 1.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5v15" />
      <path d="M15 10h2.5A1.5 1.5 0 0 1 19 11.5v9" />
      <path d="M3.5 20.5h17" />
      <path d="M8.2 8h1.6M11.4 8h1.6M8.2 11.4h1.6M11.4 11.4h1.6M8.2 14.8h1.6M11.4 14.8h1.6" opacity=".8" />
    </svg>
  );
}

export function AtomIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="9.2" ry="3.9" />
      <ellipse cx="12" cy="12" rx="9.2" ry="3.9" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="9.2" ry="3.9" transform="rotate(120 12 12)" />
    </svg>
  );
}

export function SatelliteIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" transform="rotate(45 12 12)" />
      <path d="m8.6 8.6-4.4-1.5 1.5 4.4M15.4 15.4l4.4 1.5-1.5-4.4" />
      <path d="M5.2 5.2 3.4 3.4M18.8 18.8l1.8 1.8" opacity=".6" />
      <path d="M14.8 9.2a4.6 4.6 0 0 1 0 5.6M17.4 6.6a8.2 8.2 0 0 1 0 10.8" opacity=".75" />
    </svg>
  );
}

export function LiftIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M7 3.5v17M17 3.5v17" opacity=".6" />
      <rect x="8.2" y="9" width="7.6" height="6.4" rx="1.2" />
      <path d="M12 9V5.2M10.2 6.9 12 5.1l1.8 1.8" />
      <path d="M10.4 12.2h3.2" opacity=".8" />
    </svg>
  );
}

export function WarehouseIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M3.5 20.5v-9L12 5l8.5 6.5v9" />
      <path d="M7.5 20.5v-6h9v6" />
      <path d="M7.5 17.5h9" opacity=".65" />
    </svg>
  );
}

export function LockIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <circle cx="12" cy="15.2" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function UnlockIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.9-.7" />
      <circle cx="12" cy="15.2" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CoinIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="coinGrad" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#ffe9a8" />
          <stop offset="55%" stopColor="#f5c542" />
          <stop offset="100%" stopColor="#c98a1b" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="9.2" fill="url(#coinGrad)" stroke="#8a5f10" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="6.4" fill="none" stroke="#a8731a" strokeWidth="1.1" strokeDasharray="2.4 2" />
      <path d="M12 8.2v7.6M14.6 9.6c-.6-.8-1.5-1.2-2.6-1.2-1.4 0-2.4.8-2.4 1.9 0 2.6 5.1 1.4 5.1 3.5 0 1.1-1.1 1.9-2.7 1.9-1.1 0-2.1-.5-2.7-1.3" fill="none" stroke="#7c5510" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function ShareIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 3.5 19 8v8l-7 4.5L5 16V8Z" />
      <path d="M12 3.5v17M5 8l7 4 7-4" opacity=".65" />
    </svg>
  );
}

export function FlaskIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M10 3.5h4M11 3.5v5.2L5.6 18a2 2 0 0 0 1.8 3h9.2a2 2 0 0 0 1.8-3L13 8.7V3.5" />
      <path d="M8 14.5h8" opacity=".7" />
      <circle cx="10.6" cy="17.4" r=".9" fill="currentColor" stroke="none" />
      <circle cx="13.8" cy="16" r=".7" fill="currentColor" stroke="none" opacity=".7" />
    </svg>
  );
}

export function ContractIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M7 3.5h7.5L18.5 7v13.5h-11.5Z" />
      <path d="M14.5 3.5V7h4" opacity=".7" />
      <path d="m9.3 14.6 1.9 1.9 3.6-3.9" />
    </svg>
  );
}

export function VaultIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="12" cy="12" r="4.4" />
      <path d="M12 7.6v2M12 14.4v2M7.6 12h2M14.4 12h2" opacity=".8" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CrewIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4.5 12.5a7.5 7.5 0 0 1 15 0" />
      <path d="M3 12.5h18" />
      <path d="M12 5V3.8M9.8 5.4 8.8 4M14.2 5.4l1-1.4" opacity=".7" />
      <path d="M6.5 16.5c1.6-1.4 3.4-2 5.5-2s3.9.6 5.5 2l1 4H5.5Z" />
    </svg>
  );
}

export function TrophyIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0Z" />
      <path d="M7.5 5.5H4.8a2.8 2.8 0 0 0 2.9 3.7M16.5 5.5h2.7a2.8 2.8 0 0 1-2.9 3.7" opacity=".8" />
      <path d="M12 13.5v3M8.5 20.5h7M10 16.5h4l.6 4H9.4Z" />
    </svg>
  );
}

export function ChartIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 4v15.5h16.5" opacity=".6" />
      <path d="m6.5 15 4-4.5 3 2.5 4.5-6" />
      <path d="M14.8 6.8H18v3.2" />
    </svg>
  );
}

export function MoonIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10Z" />
      <path d="m17.8 4 .5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z" fill="currentColor" stroke="none" opacity=".8" />
    </svg>
  );
}

export function CheckIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="m4.5 12.5 5 5 10-11" />
    </svg>
  );
}

export function WarnIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 4 21 19.5H3Z" />
      <path d="M12 10v4.2" />
      <circle cx="12" cy="16.9" r=".9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function BoltIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M13 2.8 5.2 13.4H11L9.8 21.2l7.8-10.6H12Z" />
    </svg>
  );
}

export function RockIcon({ size = 34, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M7.5 11.5V7.8a1.9 1.9 0 0 1 3.8 0V6.4a1.9 1.9 0 0 1 3.8 0v1.4a1.9 1.9 0 0 1 3.8 0v5.7c0 4-2.8 7-6.9 7S5.6 17.7 5.6 14v-1.2a1.9 1.9 0 0 1 1.9-1.3Z" />
      <path d="M7.5 11.5c1.8.4 3 .4 4.5 0" opacity=".6" />
    </svg>
  );
}

export function PaperIcon({ size = 34, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M8 12V5.6a1.8 1.8 0 0 1 3.6 0V4.8a1.8 1.8 0 0 1 3.6 0v.8a1.8 1.8 0 0 1 3.6 0V13c0 4.2-2.9 7.5-7.1 7.5-3.4 0-5.4-1.7-7-5L3.4 12a1.9 1.9 0 0 1 3-2.1L8 11.4" />
    </svg>
  );
}

export function ScissorsIcon({ size = 34, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <circle cx="6.2" cy="6.2" r="2.7" />
      <circle cx="6.2" cy="17.8" r="2.7" />
      <path d="M8.4 7.9 20 19.5M8.4 16.1 20 4.5" />
    </svg>
  );
}

/** Floor id -> icon component. */
export const FLOOR_ICONS: Record<string, (p: IconProps) => ReactElement> = {
  pick: PickIcon,
  gpu: ChipIcon,
  asic: AsicIcon,
  solar: SunIcon,
  dc: BuildingIcon,
  quantum: AtomIcon,
  orbital: SatelliteIcon,
};

/** Research upgrade id -> icon component (falls back to flask). */
export const UPGRADE_ICONS: Record<string, (p: IconProps) => ReactElement> = {
  picks2: PickIcon,
  coffee: BoltIcon,
  gpu2: ChipIcon,
  night: MoonIcon,
  asic2: AsicIcon,
  lift2: LiftIcon,
  solar2: SunIcon,
  union: CrewIcon,
  dc2: BuildingIcon,
  vault2: VaultIcon,
  gloves: ChartIcon,
  orbital2: SatelliteIcon,
};

/**
 * Crafted SVG manager portraits — distinct skin, hair, headgear and
 * overall colour per manager, on a tinted disc. Index matches FLOORS.
 */
const MANAGER_LOOKS = [
  { skin: "#8a5a3b", hair: "#2b1c10", gear: "#f5c542", top: "#c98a4b", beard: true, hairStyle: "short" },
  { skin: "#6e4525", hair: "#14100c", gear: "#5cc8ff", top: "#2c5f7c", beard: false, hairStyle: "braids" },
  { skin: "#4a2e1a", hair: "#0d0a08", gear: "#ff9f5c", top: "#7c4a2c", beard: true, hairStyle: "fade" },
  { skin: "#7a4a28", hair: "#1c120a", gear: "#ffd60a", top: "#8a6d1f", beard: false, hairStyle: "wrap" },
  { skin: "#5d3a20", hair: "#100c08", gear: "#a78bfa", top: "#4c3a7c", beard: false, hairStyle: "bun" },
  { skin: "#3d2716", hair: "#9aa3b2", gear: "#2ee6a8", top: "#1f5c46", beard: true, hairStyle: "grey" },
  { skin: "#66401f", hair: "#160f0a", gear: "#ff7ad9", top: "#6e2c56", beard: false, hairStyle: "long" },
] as const;

export function ManagerAvatar({ index, size = 46, hired = true }: { index: number; size?: number; hired?: boolean }) {
  const look = MANAGER_LOOKS[index % MANAGER_LOOKS.length];
  const id = `mgr${index}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="avatar" aria-hidden="true" style={hired ? undefined : { filter: "saturate(.35) brightness(.75)" }}>
      <defs>
        <radialGradient id={`${id}bg`} cx="50%" cy="32%" r="80%">
          <stop offset="0%" stopColor={look.gear} stopOpacity=".34" />
          <stop offset="100%" stopColor={look.gear} stopOpacity=".05" />
        </radialGradient>
        <clipPath id={`${id}clip`}><circle cx="24" cy="24" r="23" /></clipPath>
      </defs>
      <circle cx="24" cy="24" r="23" fill={`url(#${id}bg)`} stroke={look.gear} strokeOpacity=".45" />
      <g clipPath={`url(#${id}clip)`}>
        {/* shoulders / overalls */}
        <path d="M8 48c1.5-8 7-12 16-12s14.5 4 16 12Z" fill={look.top} />
        <path d="M19 37.5h10l-1.6 4h-6.8Z" fill="#000" opacity=".22" />
        <path d="M24 40v8" stroke="#000" strokeOpacity=".25" strokeWidth="1.6" />
        {/* neck + head */}
        <rect x="21" y="29" width="6" height="7" rx="2.4" fill={look.skin} />
        <ellipse cx="24" cy="21.5" rx="8.6" ry="9.6" fill={look.skin} />
        {/* ears */}
        <circle cx="15.6" cy="22.5" r="1.9" fill={look.skin} />
        <circle cx="32.4" cy="22.5" r="1.9" fill={look.skin} />
        {/* hair by style */}
        {look.hairStyle === "braids" && (
          <g fill={look.hair}>
            <path d="M15.4 20c-.4-6 3.4-10 8.6-10s9 4 8.6 10c-2.6-3.4-5.4-4.8-8.6-4.8s-6 1.4-8.6 4.8Z" />
            <rect x="13.8" y="18" width="3" height="13" rx="1.5" />
            <rect x="31.2" y="18" width="3" height="13" rx="1.5" />
          </g>
        )}
        {look.hairStyle === "long" && (
          <g fill={look.hair}>
            <path d="M14.6 34c-1-9 .6-16 4-19.6C21 12 27 12 29.4 14.4c3.4 3.6 5 10.6 4 19.6l-4.6-1c.8-6 .2-11-1.4-14.2-2.2 1.6-4.6 1.6-6.8 0C19 21.9 18.4 27 19.2 33Z" />
          </g>
        )}
        {look.hairStyle === "bun" && (
          <g fill={look.hair}>
            <circle cx="24" cy="9.6" r="3.6" />
            <path d="M15.4 19.6c-.2-5.6 3.6-9.2 8.6-9.2s8.8 3.6 8.6 9.2c-2.8-3-5.6-4.2-8.6-4.2s-5.8 1.2-8.6 4.2Z" />
          </g>
        )}
        {look.hairStyle === "wrap" && (
          <g>
            <path d="M15.2 18.4c.4-5.4 4-8.4 8.8-8.4s8.4 3 8.8 8.4c-2.9-1.7-5.8-2.5-8.8-2.5s-5.9.8-8.8 2.5Z" fill={look.gear} />
            <circle cx="31.5" cy="12.5" r="2.6" fill={look.gear} opacity=".85" />
          </g>
        )}
        {(look.hairStyle === "short" || look.hairStyle === "fade" || look.hairStyle === "grey") && (
          <path d="M15.6 19c0-5 3.6-8.4 8.4-8.4s8.4 3.4 8.4 8.4c-2.6-2.8-5.4-4-8.4-4s-5.8 1.2-8.4 4Z" fill={look.hair} />
        )}
        {/* beard */}
        {look.beard && (
          <path d="M17.2 24.5c.8 5 3.4 7.8 6.8 7.8s6-2.8 6.8-7.8c-1.8 2.2-4 3.2-6.8 3.2s-5-1-6.8-3.2Z" fill={look.hair} opacity=".92" />
        )}
        {/* face */}
        <circle cx="20.6" cy="22" r="1.05" fill="#17100a" />
        <circle cx="27.4" cy="22" r="1.05" fill="#17100a" />
        <path d="M19.2 19.8c.9-.6 2-.7 3-.2M25.8 19.6c1-.5 2.1-.4 3 .2" stroke="#17100a" strokeOpacity=".55" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        {!look.beard && <path d="M21.4 26.8c1.6 1.3 3.6 1.3 5.2 0" stroke="#17100a" strokeOpacity=".7" strokeWidth="1.3" fill="none" strokeLinecap="round" />}
        {/* headset for tech floors */}
        {(index === 1 || index === 4 || index === 6) && (
          <g stroke={look.gear} strokeWidth="1.7" fill="none">
            <path d="M15.8 20a8.6 8.6 0 0 1 16.4 0" />
            <rect x="13.9" y="19.4" width="3.4" height="5.4" rx="1.6" fill={look.gear} stroke="none" />
            <rect x="30.7" y="19.4" width="3.4" height="5.4" rx="1.6" fill={look.gear} stroke="none" />
            <path d="M32.4 24.8c-.4 2.6-2.2 4-4.6 4.2" />
          </g>
        )}
        {/* helmet for underground floors */}
        {(index === 0 || index === 2 || index === 5) && (
          <g>
            <path d="M14.8 16.8a9.4 9.4 0 0 1 18.4 0Z" fill={look.gear} />
            <rect x="13.4" y="16.4" width="21.2" height="2.6" rx="1.3" fill={look.gear} opacity=".88" />
            <circle cx="24" cy="12.6" r="2.1" fill="#fff7d6" />
            <circle cx="24" cy="12.6" r="3.4" fill="#ffe9a8" opacity=".35" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function SoundIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4Z" />
      <path d="M16 9.2a4 4 0 0 1 0 5.6M18.4 6.8a7.4 7.4 0 0 1 0 10.4" opacity=".8" />
    </svg>
  );
}

export function SoundOffIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size, className)}>
      <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4Z" />
      <path d="m16.5 9.5 5 5M21.5 9.5l-5 5" opacity=".85" />
    </svg>
  );
}

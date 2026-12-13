"use client";

// Original illustrations of the Home screen venues. Each scene is drawn on an 800×360
// canvas; the bottom is always grass so it blends into the striped page below it.
import { useId } from "react";
import type { Venue } from "@/lib/venues";

type SceneProps = { uid: string };

/** Tiny seeded random so the art looks the same every time (no flicker between renders). */
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** A crowd: a pattern of little heads in mixed colors. */
function Crowd({ id, colors, bg }: { id: string; colors: string[]; bg: string }) {
  const r = rand(colors.length * 97 + id.length);
  const dots = [];
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 6; x++) {
      dots.push(
        <circle key={`${x}-${y}`} cx={x * 4 + 2 + (y % 2) * 2} cy={y * 4 + 2} r={1.5} fill={colors[Math.floor(r() * colors.length)]} />,
      );
    }
  }
  return (
    <pattern id={id} width={24} height={12} patternUnits="userSpaceOnUse">
      <rect width={24} height={12} fill={bg} />
      {dots}
    </pattern>
  );
}

/** Mowed grass in bands. */
function Grass({ y, colors }: { y: number; colors: [string, string] }) {
  const bands = [];
  let top = y;
  let h = 10;
  let k = 0;
  while (top < 360) {
    bands.push(<rect key={k} x={0} y={top} width={800} height={h + 1} fill={colors[k % 2]} />);
    top += h;
    h *= 1.35;
    k++;
  }
  return <g>{bands}</g>;
}

function LightTower({ x, y, h, glowId }: { x: number; y: number; h: number; glowId: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={60} fill={`url(#${glowId})`} />
      <rect x={x - 2} y={y} width={4} height={h} fill="#3b4250" />
      <rect x={x - 22} y={y - 14} width={44} height={20} rx={2} fill="#2a2f3a" />
      {[0, 1, 2, 3].map((i) => [0, 1].map((j) => (
        <circle key={`${i}${j}`} cx={x - 15 + i * 10} cy={y - 8 + j * 9} r={3.4} fill="#fffbe0" />
      )))}
    </g>
  );
}

function Pennant({ x, y, color }: { x: number; y: number; color: string }) {
  return <path d={`M${x} ${y} l18 5 l-18 5 z`} fill={color} />;
}

/* ---------------- Ivy Wall Park: day game, brick + ivy wall, hand-turned scoreboard ---------------- */
function IvyScene({ uid }: SceneProps) {
  const r = rand(7);
  const ivy = [];
  for (let i = 0; i < 260; i++) {
    const x = r() * 800;
    const y = 232 + r() * 30;
    const shade = ["#2f6b2a", "#3a7d31", "#255a22", "#4b8f3a"][Math.floor(r() * 4)];
    ivy.push(<circle key={i} cx={x} cy={y} r={5 + r() * 5} fill={shade} />);
  }
  return (
    <>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fbcf0" />
          <stop offset="1" stopColor="#d6efff" />
        </linearGradient>
        <Crowd id={`${uid}crowd`} bg="#3d4a3e" colors={["#f2f2f2", "#2b5fb0", "#c9302c", "#f0c27a", "#7b4a2b", "#ffffff"]} />
      </defs>
      <rect width={800} height={360} fill={`url(#${uid}sky)`} />
      <g fill="#fff" opacity={0.9}>
        <ellipse cx={120} cy={50} rx={46} ry={14} />
        <ellipse cx={150} cy={42} rx={30} ry={14} />
        <ellipse cx={640} cy={34} rx={52} ry={13} />
        <ellipse cx={610} cy={28} rx={28} ry={12} />
      </g>
      {/* Neighborhood rooftops across the street, with their own little bleachers */}
      {[0, 110, 640, 720].map((x, k) => (
        <g key={x}>
          <rect x={x} y={100 + (k % 2) * 12} width={96} height={80} fill={k % 2 ? "#a2563c" : "#8c4a35"} />
          <path d={`M${x + 6} ${100 + (k % 2) * 12} l84 0 l-10 -16 l-64 0 z`} fill="#5b6470" />
          <rect x={x + 10} y={120 + (k % 2) * 12} width={14} height={18} fill="#f3e2b8" />
          <rect x={x + 40} y={120 + (k % 2) * 12} width={14} height={18} fill="#f3e2b8" />
          <rect x={x + 70} y={120 + (k % 2) * 12} width={14} height={18} fill="#f3e2b8" />
        </g>
      ))}
      {/* Bleachers */}
      <path d="M0 175 L800 175 L800 232 L0 232 Z" fill={`url(#${uid}crowd)`} />
      <rect x={0} y={170} width={800} height={6} fill="#2a5a33" />
      {/* Hand-turned scoreboard */}
      <rect x={398} y={34} width={4} height={30} fill="#4a4a4a" />
      <Pennant x={402} y={36} color="#ffffff" />
      <Pennant x={402} y={48} color="#c9302c" />
      <rect x={300} y={62} width={200} height={110} rx={3} fill="#1d4529" stroke="#123019" strokeWidth={3} />
      <circle cx={400} cy={62} r={14} fill="#f4f1e6" stroke="#1d4529" strokeWidth={3} />
      <path d="M400 62 L400 53 M400 62 L406 65" stroke="#1d4529" strokeWidth={2} />
      {Array.from({ length: 3 }).map((_, row) =>
        Array.from({ length: 10 }).map((_, col) => (
          <rect key={`${row}-${col}`} x={312 + col * 18} y={86 + row * 24} width={13} height={17} fill="#123019" />
        )),
      )}
      <g fill="#ffffff" fontFamily="Georgia, serif" fontWeight={700} fontSize={13} textAnchor="middle">
        {["0", "1", "0", "2", "0", "0", "1", "3", "0", "1"].map((d, i) => <text key={i} x={318.5 + i * 18} y={99}>{d}</text>)}
        {["1", "0", "0", "0", "2", "1", "0", "0", "4", "1"].map((d, i) => <text key={i} x={318.5 + i * 18} y={123}>{d}</text>)}
      </g>
      {/* Brick wall covered in ivy */}
      <rect x={0} y={228} width={800} height={38} fill="#9b3b2a" />
      <g>{ivy}</g>
      <rect x={378} y={238} width={44} height={18} fill="#3a7d31" />
      <text x={400} y={252} fill="#ffffff" fontSize={15} fontWeight={800} textAnchor="middle" fontFamily="Georgia, serif">400</text>
      {/* Warning track + grass */}
      <rect x={0} y={266} width={800} height={14} fill="#b9764c" />
      <Grass y={280} colors={["#3f8f3a", "#4a9c43"]} />
    </>
  );
}

/* ---------------- Big Green Wall Park: huge green left-field wall, late afternoon ---------------- */
function GreenWallScene({ uid }: SceneProps) {
  return (
    <>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5f9fd9" />
          <stop offset="0.7" stopColor="#f7d9a6" />
          <stop offset="1" stopColor="#ffc98a" />
        </linearGradient>
        <radialGradient id={`${uid}glow`}>
          <stop offset="0" stopColor="#fff8d0" stopOpacity={0.6} />
          <stop offset="1" stopColor="#fff8d0" stopOpacity={0} />
        </radialGradient>
        <Crowd id={`${uid}crowd`} bg="#2c3a48" colors={["#f2f2f2", "#c9302c", "#1d3a6b", "#f0c27a", "#ffffff", "#8a5a3b"]} />
      </defs>
      <rect width={800} height={360} fill={`url(#${uid}sky)`} />
      {/* City behind the park */}
      <g fill="#8b93a3" opacity={0.85}>
        <rect x={560} y={80} width={40} height={130} />
        <rect x={605} y={110} width={50} height={100} />
        <rect x={660} y={60} width={34} height={150} />
        <rect x={700} y={100} width={60} height={110} />
        <rect x={765} y={84} width={35} height={126} />
      </g>
      {/* Seats on top of the wall */}
      <rect x={0} y={96} width={520} height={28} fill={`url(#${uid}crowd)`} />
      <rect x={0} y={92} width={520} height={5} fill="#22543a" />
      <LightTower x={150} y={40} h={56} glowId={`${uid}glow`} />
      <LightTower x={400} y={46} h={50} glowId={`${uid}glow`} />
      {/* The big green wall */}
      <rect x={0} y={124} width={520} height={148} fill="#2d6343" />
      <rect x={0} y={124} width={520} height={6} fill="#24533a" />
      {/* Hand-operated scoreboard built into the wall */}
      <rect x={130} y={150} width={240} height={90} fill="#224d34" stroke="#1a3d29" strokeWidth={3} />
      {Array.from({ length: 3 }).map((_, row) =>
        Array.from({ length: 11 }).map((_, col) => (
          <rect key={`${row}-${col}`} x={140 + col * 20.5} y={160 + row * 26} width={15} height={19} fill="#163525" />
        )),
      )}
      <g fill="#ffffff" fontFamily="Georgia, serif" fontWeight={700} fontSize={14} textAnchor="middle">
        {["0", "0", "2", "0", "1", "0", "0", "3", "0"].map((d, i) => <text key={i} x={147.5 + i * 20.5} y={175}>{d}</text>)}
        {["1", "0", "0", "1", "0", "2", "0", "0", "1"].map((d, i) => <text key={i} x={147.5 + i * 20.5} y={201}>{d}</text>)}
      </g>
      <text x={460} y={250} fill="#f4f1e6" fontSize={18} fontWeight={800} fontFamily="Georgia, serif" textAnchor="middle">310</text>
      {/* Foul pole */}
      <rect x={516} y={60} width={7} height={212} fill="#f2cf3a" />
      {/* Lower stands on the right */}
      <path d="M523 196 L800 180 L800 272 L523 272 Z" fill={`url(#${uid}crowd)`} />
      <path d="M523 196 L800 180 L800 172 L523 188 Z" fill="#22543a" />
      <rect x={523} y={262} width={277} height={10} fill="#1d3a6b" />
      <rect x={0} y={272} width={800} height={12} fill="#b9764c" />
      <Grass y={284} colors={["#3c8a3f", "#47984a"]} />
    </>
  );
}

/* ---------------- Night Lights Park: three decks, white roof trim, light towers ---------------- */
function NightScene({ uid }: SceneProps) {
  const r = rand(21);
  const stars = Array.from({ length: 70 }, (_, i) => (
    <circle key={i} cx={r() * 800} cy={r() * 110} r={r() * 1.4 + 0.4} fill="#ffffff" opacity={0.5 + r() * 0.5} />
  ));
  return (
    <>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#040a1c" />
          <stop offset="1" stopColor="#1d3266" />
        </linearGradient>
        <radialGradient id={`${uid}glow`}>
          <stop offset="0" stopColor="#fffbe0" stopOpacity={0.75} />
          <stop offset="1" stopColor="#fffbe0" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${uid}field`} cx="0.5" cy="1" r="0.8">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.18} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
        <Crowd id={`${uid}crowd`} bg="#1a2440" colors={["#e8ecf5", "#1d3a6b", "#9aa6c0", "#f0c27a", "#ffffff", "#c9302c"]} />
        <pattern id={`${uid}frieze`} width={20} height={14} patternUnits="userSpaceOnUse">
          <rect width={20} height={14} fill="#13254a" />
          <path d="M0 0 L20 0 L20 3 Q10 14 0 3 Z" fill="#f2f4f8" />
        </pattern>
      </defs>
      <rect width={800} height={360} fill={`url(#${uid}sky)`} />
      <g>{stars}</g>
      <circle cx={690} cy={46} r={16} fill="#f6f1d8" />
      {/* Three decks of seats */}
      <path d="M0 110 Q400 70 800 110 L800 160 Q400 125 0 160 Z" fill={`url(#${uid}crowd)`} />
      <path d="M0 98 Q400 58 800 98 L800 112 Q400 72 0 112 Z" fill={`url(#${uid}frieze)`} />
      <path d="M0 160 Q400 125 800 160 L800 166 Q400 131 0 166 Z" fill="#13254a" />
      <path d="M0 166 Q400 131 800 166 L800 205 Q400 175 0 205 Z" fill={`url(#${uid}crowd)`} />
      <path d="M0 205 Q400 175 800 205 L800 211 Q400 181 0 211 Z" fill="#13254a" />
      <path d="M0 211 Q400 181 800 211 L800 246 Q400 222 0 246 Z" fill={`url(#${uid}crowd)`} />
      <LightTower x={90} y={50} h={60} glowId={`${uid}glow`} />
      <LightTower x={400} y={28} h={50} glowId={`${uid}glow`} />
      <LightTower x={710} y={50} h={60} glowId={`${uid}glow`} />
      {/* Outfield wall */}
      <path d="M0 246 Q400 222 800 246 L800 272 Q400 250 0 272 Z" fill="#13254a" />
      <text x={400} y={262} fill="#ffffff" fontSize={15} fontWeight={800} textAnchor="middle" fontFamily="Georgia, serif">408</text>
      <path d="M0 272 Q400 250 800 272 L800 284 L0 284 Z" fill="#9c6845" />
      <Grass y={284} colors={["#2f8a43", "#3a9a4e"]} />
      <rect y={200} width={800} height={160} fill={`url(#${uid}field)`} />
    </>
  );
}

/* ---------------- Snow Bowl: open-air football stadium in the snow ---------------- */
function SnowScene({ uid }: SceneProps) {
  const r = rand(5);
  const flakes = Array.from({ length: 90 }, (_, i) => (
    <circle key={i} cx={r() * 800} cy={r() * 360} r={r() * 2 + 1} fill="#ffffff" opacity={0.6 + r() * 0.4} />
  ));
  const lines = [];
  // Yard lines get closer together as they go away from you.
  for (let i = 0, y = 352, gap = 34; y > 262 && gap > 3; i++) {
    lines.push(<rect key={i} x={0} y={y} width={800} height={i === 0 ? 3 : 2} fill="#ffffff" opacity={0.9} />);
    gap *= 0.72;
    y -= gap;
  }
  return (
    <>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a3b5e" />
          <stop offset="1" stopColor="#9aaecf" />
        </linearGradient>
        <radialGradient id={`${uid}glow`}>
          <stop offset="0" stopColor="#fffbe0" stopOpacity={0.6} />
          <stop offset="1" stopColor="#fffbe0" stopOpacity={0} />
        </radialGradient>
        <Crowd id={`${uid}crowd`} bg="#2a3a30" colors={["#2f6a3a", "#e8b23a", "#ffffff", "#e8b23a", "#24422f", "#c9302c"]} />
      </defs>
      <rect width={800} height={360} fill={`url(#${uid}sky)`} />
      {/* The bowl */}
      <path d="M0 96 L800 96 L800 258 L0 258 Z" fill={`url(#${uid}crowd)`} />
      <rect x={0} y={90} width={800} height={8} fill="#f4f6fb" />
      <rect x={0} y={170} width={800} height={5} fill="#24422f" />
      <LightTower x={60} y={42} h={52} glowId={`${uid}glow`} />
      <LightTower x={740} y={42} h={52} glowId={`${uid}glow`} />
      {/* Scoreboard */}
      <rect x={330} y={36} width={140} height={56} rx={3} fill="#17291e" stroke="#e8b23a" strokeWidth={3} />
      <g fontFamily="ui-monospace, Menlo, monospace" fontWeight={700} textAnchor="middle">
        <text x={370} y={60} fill="#ffd25a" fontSize={11}>HOME</text>
        <text x={430} y={60} fill="#ffd25a" fontSize={11}>AWAY</text>
        <text x={370} y={82} fill="#ffffff" fontSize={18}>14</text>
        <text x={430} y={82} fill="#ffffff" fontSize={18}>10</text>
      </g>
      <rect x={0} y={250} width={800} height={10} fill="#e8b23a" />
      {/* Field with yard lines, snow piled along the edges */}
      <rect x={0} y={260} width={800} height={100} fill="#3b7d3e" />
      <g>{lines}</g>
      {/* Goal post */}
      <g fill="#f2d23a">
        <rect x={398} y={232} width={5} height={56} />
        <rect x={340} y={230} width={120} height={5} />
        <rect x={338} y={150} width={5} height={84} />
        <rect x={457} y={150} width={5} height={84} />
      </g>
      <g fill="#ffffff">
        <ellipse cx={30} cy={300} rx={70} ry={30} />
        <ellipse cx={780} cy={318} rx={80} ry={34} />
        <ellipse cx={400} cy={262} rx={420} ry={5} opacity={0.75} />
      </g>
      <g>{flakes}</g>
    </>
  );
}

/* ---------------- Sunset Arches Bowl: big open bowl, peristyle arches with a torch ---------------- */
function ArchesScene({ uid }: SceneProps) {
  const lines = [];
  for (let i = 0, y = 352, gap = 32; y > 268 && gap > 3; i++) {
    lines.push(<rect key={i} x={0} y={y} width={800} height={2} fill="#ffffff" opacity={0.85} />);
    gap *= 0.74;
    y -= gap;
  }
  const palm = (x: number, s: number) => (
    <g key={x} transform={`translate(${x} 0) scale(${s} 1)`} fill="#3a1e2c">
      <path d="M-3 250 Q4 170 -1 110 L4 110 Q10 170 4 250 Z" />
      <path d="M1 112 q-30 -6 -48 12 q24 -20 48 -12 Z" />
      <path d="M1 112 q30 -8 50 8 q-26 -16 -50 -8 Z" />
      <path d="M1 112 q-14 -22 -40 -22 q28 4 40 22 Z" />
      <path d="M1 112 q16 -24 42 -20 q-28 2 -42 20 Z" />
      <path d="M1 112 q-4 -26 -18 -36 q16 12 18 36 Z" />
    </g>
  );
  return (
    <>
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4d5fa8" />
          <stop offset="0.45" stopColor="#e9806a" />
          <stop offset="0.8" stopColor="#ffc77a" />
        </linearGradient>
        <Crowd id={`${uid}crowd`} bg="#5a2a24" colors={["#f2b84b", "#8a1f1f", "#ffffff", "#f6e1b0", "#8a1f1f", "#2b2b2b"]} />
      </defs>
      <rect width={800} height={360} fill={`url(#${uid}sky)`} />
      <circle cx={600} cy={140} r={46} fill="#ffe1a0" opacity={0.95} />
      {/* The bowl */}
      <path d="M0 150 Q400 186 800 150 L800 262 L0 262 Z" fill={`url(#${uid}crowd)`} />
      <path d="M0 144 Q400 180 800 144 L800 152 Q400 188 0 152 Z" fill="#f6e1b0" />
      {palm(40, 1)}
      {palm(110, 0.8)}
      {palm(740, 1)}
      {/* Peristyle: a row of tall arches with a torch on top */}
      <rect x={250} y={112} width={300} height={110} fill="#e9cf9d" />
      <rect x={244} y={104} width={312} height={12} fill="#d8b97f" />
      {Array.from({ length: 7 }).map((_, i) => (
        <path key={i} d={`M${262 + i * 41} 222 L${262 + i * 41} 146 Q${277 + i * 41} 124 ${292 + i * 41} 146 L${292 + i * 41} 222 Z`} fill="#6e3a2c" />
      ))}
      <g>
        <path d="M388 104 L400 76 L412 104 Z" fill="#7a5a3a" />
        <path d="M400 46 Q414 62 406 76 Q400 70 400 76 Q392 70 394 76 Q386 62 400 46 Z" fill="#ffb03a" />
        <path d="M400 58 Q407 66 403 74 L397 74 Q393 66 400 58 Z" fill="#fff0a0" />
      </g>
      <rect x={0} y={254} width={800} height={10} fill="#8a1f1f" />
      {/* Field with yard lines and a red end zone */}
      <rect x={0} y={264} width={800} height={96} fill="#3f8a3c" />
      <rect x={0} y={264} width={800} height={12} fill="#8a1f1f" />
      <g>{lines}</g>
      <g fill="#f2d23a">
        <rect x={398} y={226} width={5} height={56} />
        <rect x={346} y={224} width={108} height={5} />
        <rect x={344} y={150} width={5} height={78} />
        <rect x={451} y={150} width={5} height={78} />
      </g>
    </>
  );
}

const SCENES: Record<string, (p: SceneProps) => React.ReactElement> = {
  "ivy-wall": IvyScene,
  "green-wall": GreenWallScene,
  "night-lights": NightScene,
  "snow-bowl": SnowScene,
  "sunset-arches": ArchesScene,
};

export function VenueScene({ venue, className }: { venue: Venue; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const Scene = SCENES[venue.id] ?? IvyScene;
  return (
    <svg className={className} viewBox="0 0 800 360" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false">
      <Scene uid={uid} />
    </svg>
  );
}

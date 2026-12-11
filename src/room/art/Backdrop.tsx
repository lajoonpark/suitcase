import { memo } from "react";
import { ellipse, Ink, INK, PAPER, rect, Rough } from "./ink";
import styles from "../room.module.css";

/** Scene units. The floor starts at FLOOR; the top is cropped on wide windows. */
const W = 1600;
const H = 560;
const FLOOR = 424;
const VIEW = `0 0 ${W} ${H}`;
const LAMPS = { floor: { x: 590, y: 226 }, left: { x: 1168, y: 178 }, right: { x: 1448, y: 160 } };

const planks = Array.from({ length: 27 }, (_, i) => i * 62 - 20);
const floorLines = Array.from({ length: 22 }, (_, i) => i * 90 - 160);

function FoamPanel({ x, y, color }: { x: number; y: number; color: string }) {
  const s = 32;
  return (
    <g>
      <Ink d={rect(x, y, s * 4, s * 4, 6)} fill={color} w={3} />
      {Array.from({ length: 16 }, (_, i) => {
        const px = x + (i % 4) * s;
        const py = y + Math.floor(i / 4) * s;
        return <path key={i} d={`M${px + 6} ${py + s - 6}L${px + s / 2} ${py + 7}L${px + s - 6} ${py + s - 6}Z`} fill={INK} opacity={0.2} />;
      })}
    </g>
  );
}

function Pendant({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g>
      <path d={`M${x} 0V${y - 40}`} stroke={INK} strokeWidth={4} />
      <Ink d={`M${x - 14} ${y - 42}H${x + 14}L${x + 54} ${y}H${x - 54}Z`} fill={color} />
      <Ink d={`M${x - 16} ${y}Q${x} ${y + 24} ${x + 16} ${y}Z`} fill="#ffe2a0" w={3} off={[0, 0]} />
    </g>
  );
}

function Plant({ x, y }: { x: number; y: number }) {
  const leaves = [
    "M0 0C-14 -60 -60 -84 -82 -118C-40 -116 -4 -70 0 0Z",
    "M0 0C-8 -72 -24 -116 -18 -164C10 -124 16 -62 0 0Z",
    "M0 0C10 -66 48 -100 70 -138C72 -92 40 -42 0 0Z",
    "M0 0C24 -34 70 -48 98 -70C84 -26 42 -2 0 0Z",
    "M0 0C-26 -28 -66 -34 -92 -50C-72 -10 -36 0 0 0Z",
  ];
  return (
    <g transform={`translate(${x} ${y})`}>
      {leaves.map((d, i) => (
        <Ink key={i} d={d} fill={i % 2 ? "#5d6c41" : "#46532f"} w={3} />
      ))}
      <Ink d="M-36 0H36L28 62H-28Z" fill="#a4552f" />
    </g>
  );
}

/** The old instrument case the band travels in, covered in stickers. */
function SuitcaseProp({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M56 -2V-18Q56 -26 64 -26H96Q104 -26 104 -18V-2" fill="none" stroke={INK} strokeWidth={7} />
      <Ink d={rect(0, 0, 160, 96, 12)} fill="#8a5a33" />
      <path d="M0 34H160" stroke={INK} strokeWidth={3} />
      <Ink d={rect(30, 26, 14, 18, 2)} fill="#e0a23a" w={3} off={[0, 0]} />
      <Ink d={rect(116, 26, 14, 18, 2)} fill="#e0a23a" w={3} off={[0, 0]} />
      <Ink d={ellipse(76, 66, 18)} fill="#c8523a" w={3} off={[1, 1]} />
      <path d="M76 54L80 63L89 64L82 70L84 79L76 74L68 79L70 70L63 64L72 63Z" fill={PAPER} />
      <g transform="rotate(-9 34 72)">
        <Ink d={rect(12, 60, 40, 22, 3)} fill="#4f8d84" w={3} off={[1, 1]} />
      </g>
      <g transform="rotate(12 130 68)">
        <Ink d={rect(110, 56, 34, 24, 3)} fill={PAPER} w={3} off={[1, 1]} />
        <path d="M118 74L127 62L136 74Z" fill="#c8523a" />
      </g>
    </g>
  );
}

function Shelf() {
  const spines = ["#a4552f", "#e0a23a", "#5d6c41", "#8a4a5a", "#4f7d78", "#c98a4a", "#7a3630", "#5d6c41", "#d8c49a", "#a4552f", "#4f7d78", "#e0a23a"];
  return (
    <g>
      {spines.map((c, i) => (
        <Ink key={i} d={rect(690 + i * 13, 214 + (i % 3) * 3, 11, 62 - (i % 3) * 3)} fill={c} w={2.5} off={[1, 1]} />
      ))}
      <Ink d={ellipse(884, 246, 28)} fill="#1f1410" w={3} off={[0, 0]} />
      <path d={ellipse(884, 246, 10)} fill="#e0a23a" />
      <Ink d={rect(672, 276, 252, 12)} fill="#8a5a33" />
    </g>
  );
}

function BackWindow({ dusk }: { dusk: boolean }) {
  const sky = dusk ? "#33405e" : "#e49a4e";
  return (
    <g transform="translate(-140 -6)">
      <Ink d={rect(392, 150, 168, 148)} fill="#6b4226" w={5} />
      <path d={rect(404, 162, 144, 124)} fill={sky} />
      {dusk ? (
        <>
          <path d="M500 190A17 17 0 1 0 516 212A14 14 0 0 1 500 190Z" fill="#f0dfc0" />
          <circle cx={430} cy={184} r={2.4} fill="#f0dfc0" />
          <circle cx={456} cy={206} r={1.8} fill="#f0dfc0" />
          <circle cx={470} cy={178} r={1.8} fill="#f0dfc0" />
        </>
      ) : (
        <circle cx={500} cy={236} r={26} fill="#f8d078" />
      )}
      <path d="M404 262L428 246L450 258L478 238L508 256L530 244L548 254V286H404Z" fill={dusk ? "#1f2637" : "#8a4a2c"} />
      <path d="M476 162V286M404 224H548" stroke={INK} strokeWidth={5} />
    </g>
  );
}

/** Walls, floor and props. Drawn once; only the window changes, between songs. */
export const Backdrop = memo(function Backdrop({ dusk }: { dusk: boolean }) {
  return (
    <svg className={styles.backdrop} viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <Rough id="rough-room" scale={10}>
        <path d={rect(-20, -20, W + 40, FLOOR + 20)} fill="#5a2a27" />
        {/* wood panelling along the lower wall */}
        <path d={rect(-20, 306, W + 40, FLOOR - 306)} fill="#6b4226" />
        {planks.map((x, i) => (
          <path key={x} d={rect(x, 308, 58, FLOOR - 308)} fill={i % 3 === 0 ? "#734829" : i % 3 === 1 ? "#653d23" : "#6b4226"} />
        ))}
        <path d={planks.map((x) => `M${x} 308V${FLOOR}`).join("")} stroke={INK} strokeWidth={2.5} opacity={0.6} />
        <Ink d={rect(-20, 298, W + 40, 12)} fill="#8a5a33" w={4} />

        <FoamPanel x={96} y={146} color="#4f5b3a" />
        <BackWindow dusk={dusk} />
        <Shelf />
        <FoamPanel x={1226} y={146} color="#4f5b3a" />
        <FoamPanel x={1016} y={146} color="#7d5a24" />

        {/* floor */}
        <path d={rect(-20, FLOOR, W + 40, H - FLOOR + 20)} fill="#3b241a" />
        <path
          d={floorLines.map((x) => `M${x} ${H + 10}L${W / 2 + (x - W / 2) * 0.78} ${FLOOR}`).join("")}
          stroke={INK}
          strokeWidth={2.5}
          opacity={0.7}
        />
        <Ink d={rect(-20, FLOOR - 10, W + 40, 12)} fill="#4a2d1c" w={3} />

        {/* rugs */}
        <Ink d={`M${1080} ${FLOOR + 34}H1560L1600 ${H + 10}H1030Z`} fill="#7a3630" w={4} />
        <path d={`M1098 ${FLOOR + 48}H1546L1574 ${H - 14}H1060Z`} fill="none" stroke="#e0a23a" strokeWidth={5} strokeDasharray="16 10" />
        <path d={`M1116 ${FLOOR + 62}H1530L1550 ${H - 32}H1088Z`} fill="#8f4a38" />
        <Ink d={ellipse(440, FLOOR + 74, 168, 34)} fill="#4f5b3a" w={4} />
        <path d={ellipse(440, FLOOR + 74, 138, 25)} fill="none" stroke="#c9a65a" strokeWidth={4} strokeDasharray="12 9" />

        {/* cables */}
        <path
          d={`M236 ${FLOOR + 40}C300 ${FLOOR + 110} 350 ${FLOOR + 20} 420 ${FLOOR + 104}S600 ${FLOOR + 116} 660 ${FLOOR + 92}S950 ${FLOOR + 130} 1060 ${FLOOR + 104}`}
          fill="none"
          stroke={INK}
          strokeWidth={6}
        />

        {/* floor lamp */}
        <path d={`M${LAMPS.floor.x} ${LAMPS.floor.y}V${FLOOR + 36}`} stroke={INK} strokeWidth={7} />
        <Ink d={ellipse(LAMPS.floor.x, FLOOR + 40, 34, 8)} fill="#e0a23a" w={4} />
        <Ink
          d={`M${LAMPS.floor.x - 26} ${LAMPS.floor.y - 58}H${LAMPS.floor.x + 26}L${LAMPS.floor.x + 50} ${LAMPS.floor.y + 6}H${LAMPS.floor.x - 50}Z`}
          fill="#f2c46a"
        />
        <Pendant x={LAMPS.left.x} y={LAMPS.left.y} color="#c8523a" />
        <Pendant x={LAMPS.right.x} y={LAMPS.right.y} color="#4f7d78" />

        <Plant x={52} y={FLOOR - 8} />
        <SuitcaseProp x={1002} y={FLOOR - 42} />
      </Rough>
      {/* paper grain */}
      <filter id="grain">
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="3" />
        <feColorMatrix values="0 0 0 0 0.94  0 0 0 0 0.87  0 0 0 0 0.75  0 0 0 1.5 -0.7" />
      </filter>
      <rect width={W} height={H} filter="url(#grain)" opacity={0.16} />
    </svg>
  );
});

/** Pools of lamplight, on their own layer so only their opacity changes. */
export const Lamplight = memo(function Lamplight() {
  return (
    <svg className={styles.lamplight} data-light="lamps" viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <radialGradient id="lamp">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.85" />
          <stop offset="0.35" stopColor="#f5ad4e" stopOpacity="0.36" />
          <stop offset="1" stopColor="#e07a2e" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={LAMPS.floor.x} cy={LAMPS.floor.y} r={330} fill="url(#lamp)" />
      <circle cx={LAMPS.left.x} cy={LAMPS.left.y + 24} r={280} fill="url(#lamp)" />
      <circle cx={LAMPS.right.x} cy={LAMPS.right.y + 24} r={280} fill="url(#lamp)" />
    </svg>
  );
});

/** Thin pale streaks inside the two panes of the back window, repeated vertically for a seamless loop. */
const RAIN_STREAKS: [x: number, y: number, len: number][] = [
  [276, 162, 22], [292, 198, 28], [308, 172, 20], [324, 230, 26],
  [284, 246, 24], [302, 212, 22], [318, 184, 18], [330, 256, 20],
  [350, 176, 24], [364, 220, 28], [378, 166, 20], [394, 204, 26],
  [356, 248, 22], [372, 192, 24], [386, 240, 20], [400, 174, 22],
];

/** What falls in through the back window: moonlight after dusk, low sun otherwise, and rain on the panes. */
export const WindowLight = memo(function WindowLight() {
  const panes = ["M266 158H334V278H266Z", "M340 158H406V278H340Z"];
  const shafts = ["M266 158L334 158L622 560L440 560L266 278Z", "M340 158L406 158L838 560L656 560L340 278Z"];
  return (
    <>
      {(["moon", "sun"] as const).map((name) => (
        <svg key={name} className={styles.beam} data-light={name} viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs>
            <linearGradient id={`beam-${name}`} x1="266" y1="158" x2="640" y2="560" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={name === "moon" ? "#b9cdf5" : "#ffd27a"} stopOpacity="0.62" />
              <stop offset="1" stopColor={name === "moon" ? "#7f9ad6" : "#f0913a"} stopOpacity="0.12" />
            </linearGradient>
          </defs>
          <path d={[...shafts, ...panes].join("")} fill={`url(#beam-${name})`} />
        </svg>
      ))}
      <svg className={styles.rain} data-light="rain" viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <clipPath id="window-panes">
            <path d={panes.join("")} />
          </clipPath>
        </defs>
        <g clipPath="url(#window-panes)">
          <g className={styles.rainDrops}>
            {[0, -120].map((dy) => (
              <g key={dy} transform={`translate(0 ${dy})`}>
                {RAIN_STREAKS.map(([x, y, len], i) => (
                  <line key={i} x1={x} y1={y} x2={x - 4} y2={y + len} stroke="#dce8ff" strokeWidth={1.6} strokeLinecap="round" opacity={0.72} />
                ))}
              </g>
            ))}
          </g>
        </g>
      </svg>
    </>
  );
});

/**
 * A quiet ink-wash horizon with drifting mist, fixed at the foot of every
 * screen. Pure inline SVG — no assets, no network. Decorative only.
 */

export default function ZenScene() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 select-none overflow-hidden"
    >
      <svg
        viewBox="0 0 1440 320"
        preserveAspectRatio="xMidYMax slice"
        className="block h-[30vh] w-full animate-fade-in"
      >
        {/* far ridge — soft rolling curves */}
        <path
          d="M0 220 C 140 150, 260 200, 400 175 S 660 110, 820 170 S 1100 200, 1240 150 S 1390 185, 1440 170 L1440 320 L0 320 Z"
          fill="#8fc2a3"
          opacity="0.05"
        />

        {/* drifting mist band */}
        <g className="animate-mist">
          <rect
            x="-140"
            y="208"
            width="1720"
            height="30"
            rx="15"
            fill="#e9e5d6"
            opacity="0.03"
          />
          <rect
            x="40"
            y="244"
            width="1520"
            height="22"
            rx="11"
            fill="#e9e5d6"
            opacity="0.025"
          />
        </g>

        {/* mid ridge */}
        <path
          d="M0 280 C 180 215, 340 265, 520 240 S 800 185, 980 245 S 1240 270, 1360 230 L1440 250 L1440 320 L0 320 Z"
          fill="#3f6b52"
          opacity="0.13"
        />

        {/* near bank, darkest — grounds the page */}
        <path
          d="M0 320 C 220 290, 420 312, 640 300 S 1040 282, 1260 306 L1440 295 L1440 320 Z"
          fill="#0a120d"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}

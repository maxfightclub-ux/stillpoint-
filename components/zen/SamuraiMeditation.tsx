/**
 * A meditating samurai, seated in seiza before a low moon with his katana laid
 * on the ground in front of him. Hand-drawn inline SVG in the app's sumi-e
 * idiom — no asset, no network — themed entirely with the StillPoint palette so
 * it sits inside the page rather than on top of it. The faint open ring behind
 * him is the same enso motif used elsewhere in the app.
 */

interface SamuraiMeditationProps {
  className?: string;
}

export default function SamuraiMeditation({
  className = "",
}: SamuraiMeditationProps) {
  return (
    <svg
      viewBox="0 0 360 320"
      className={className}
      role="img"
      aria-label="A samurai sitting in meditation before a low moon, his sword laid on the ground in front of him."
    >
      <defs>
        <radialGradient id="sp-moon" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--color-jade)" stopOpacity="0.18" />
          <stop offset="55%" stopColor="var(--color-jade)" stopOpacity="0.06" />
          <stop offset="100%" stopColor="var(--color-jade)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sp-robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b6bbab" />
          <stop offset="52%" stopColor="#838d7a" />
          <stop offset="100%" stopColor="#525c4c" />
        </linearGradient>
      </defs>

      {/* Moon glow */}
      <circle
        cx="180"
        cy="134"
        r="98"
        fill="url(#sp-moon)"
        className="animate-bloom"
      />

      {/* Enso — the open brush ring, the app's recurring motif */}
      <path
        d="M 214 47 A 92 92 0 1 0 250 74"
        fill="none"
        stroke="var(--color-jade)"
        strokeOpacity="0.22"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Ground: a quiet line and a soft contact shadow */}
      <line
        x1="58"
        y1="251"
        x2="302"
        y2="251"
        stroke="var(--color-stone)"
        strokeOpacity="0.14"
      />
      <ellipse cx="180" cy="251" rx="78" ry="7" fill="#0a120d" opacity="0.5" />

      {/* The seated figure — one robe silhouette, sloping shoulders to a wide
          seated base, with a collar V at the neck */}
      <g fill="url(#sp-robe)">
        <path d="M 112 250 C 116 214 138 196 150 176 C 154 168 160 162 172 160 L 180 169 L 188 160 C 200 162 206 168 210 176 C 222 196 244 214 248 250 Z" />
        {/* neck */}
        <rect x="173" y="146" width="14" height="16" rx="6" />
        {/* head */}
        <circle cx="180" cy="132" r="16" />
        {/* topknot */}
        <rect x="177.5" y="112" width="5" height="8" rx="2.5" />
        <circle cx="180" cy="110" r="5.5" />
      </g>

      {/* hands cupped in the lap */}
      <ellipse cx="180" cy="210" rx="15" ry="6" fill="#454e3f" opacity="0.65" />

      {/* robe folds — collar, sash, centre line, sleeves, folded knees */}
      <g
        fill="none"
        stroke="#394237"
        strokeLinecap="round"
        strokeOpacity="0.5"
      >
        <path d="M 172 160 L 180 170 L 188 160" strokeWidth="1.4" />
        <path d="M 180 172 L 180 244" strokeWidth="1.1" />
        <path d="M 150 199 Q 180 207 210 199" strokeWidth="3" strokeOpacity="0.35" />
        <path d="M 150 178 Q 139 199 158 212" strokeWidth="1.1" />
        <path d="M 210 178 Q 221 199 202 212" strokeWidth="1.1" />
        <path d="M 128 248 Q 150 231 174 245" strokeWidth="1.1" />
        <path d="M 232 248 Q 210 231 186 245" strokeWidth="1.1" />
      </g>

      {/* the katana, laid on the ground in front of him */}
      <g strokeLinecap="round">
        {/* blade */}
        <path
          d="M 110 264 Q 180 256 246 261"
          fill="none"
          stroke="#cdd2c8"
          strokeOpacity="0.85"
          strokeWidth="2.6"
        />
        {/* edge highlight */}
        <path
          d="M 116 263 Q 180 256 240 260"
          fill="none"
          stroke="var(--color-snow)"
          strokeOpacity="0.3"
          strokeWidth="0.8"
        />
        {/* tsuba (guard) */}
        <ellipse cx="248" cy="261" rx="3" ry="7" fill="var(--color-bronze)" />
        {/* tsuka (handle) */}
        <rect
          x="251"
          y="257"
          width="26"
          height="8"
          rx="4"
          fill="var(--color-bronze)"
          opacity="0.9"
        />
        {/* kashira (pommel) */}
        <circle cx="278" cy="261" r="2.4" fill="var(--color-bronze)" />
      </g>
    </svg>
  );
}

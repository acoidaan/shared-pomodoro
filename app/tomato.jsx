"use client";

import { useId } from "react";

// Tomate de ensalada, con sus gajos. `ripe` (0-1) es hasta dónde ha madurado,
// de abajo arriba como en la mata; `size` (0-1), cuánto ha crecido.
const BODY =
  "M100 52C88 38 66 37 49 47C24 58 8 82 9 111C10 152 46 183 100 183C154 183 190 152 191 111C192 82 176 58 151 47C134 37 112 38 100 52Z";
// Surcos que nacen en el cáliz y se pierden hacia la mitad.
const RIBS = [
  "M95 52C88 74 87 96 90 122C94 98 98 76 101 54Z",
  "M66 44C46 62 38 86 39 114C46 90 56 68 74 48Z",
  "M134 44C154 62 162 86 161 114C154 90 144 68 126 48Z",
];
const SHADE =
  "M191 111C192 82 176 58 151 47C172 66 178 92 170 118C158 154 118 172 62 173C74 179 87 183 100 183C154 183 190 152 191 111Z";
const CALYX =
  "M100 55C93 60 83 70 66 71C74 63 78 58 80 54C68 56 55 53 45 45C58 45 70 42 79 40C74 34 71 26 72 17C80 27 88 33 95 36C97 28 98 20 97 8L105 7C105 19 106 28 108 35C116 31 125 25 133 15C133 26 128 34 123 39C133 42 145 43 157 41C147 51 134 55 122 54C126 60 131 65 139 71C122 71 109 62 100 55Z";

export function Tomato({ ripe = 1, size = 1, children, className = "", ...props }) {
  const id = useId();
  const scale = 0.28 + size * 0.72;
  const grown =
    size < 1 ? { transform: `scale(${scale})`, "--grown": scale } : undefined;
  const edge = 100 - Math.min(1, Math.max(0, ripe)) * 118;
  return (
    <span className={`tomato ${className}`} {...props}>
      <svg viewBox="0 0 200 192" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
            <stop offset={`${edge}%`} stopColor="#fff" stopOpacity="0" />
            <stop offset={`${edge + 18}%`} stopColor="#fff" stopOpacity="1" />
          </linearGradient>
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="30" width="200" height="160">
            <rect x="0" y="30" width="200" height="160" fill={`url(#${id}g)`} />
          </mask>
        </defs>
        <g className="tomato-fruit" style={grown}>
          <path d={BODY} className="tomato-green" />
          <path d={BODY} className="tomato-ripe" mask={`url(#${id}m)`} />
          <g className="tomato-ribs">
            {RIBS.map((d) => (
              <path key={d} d={d} />
            ))}
            <path d={SHADE} />
          </g>
          <path
            d="M24 100C25 84 32 71 43 64C46 70 38 82 36 98C34 108 24 110 24 100Z"
            className="tomato-shine"
          />
        </g>
        <path d={CALYX} className="tomato-calyx" />
      </svg>
      {children && (
        <span className="tomato-stickers" style={grown}>
          {children}
        </span>
      )}
    </span>
  );
}

// Pegatina de fruta con la inicial: así aparece cada persona en toda la app.
export function Sticker({ name, color, className = "", ...props }) {
  return (
    <span
      className={`sticker ${className}`}
      style={{ "--sticker": color, ...props.style }}
      title={props.title}
      aria-hidden="true"
    >
      {(name || "?").trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

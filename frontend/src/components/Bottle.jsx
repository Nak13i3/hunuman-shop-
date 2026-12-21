import { useId } from 'react';

/** Original drawn drinks (bottle, can, carton) tinted with the product colour. */
export default function Bottle({ color = '#0b6e4f', kind = 'bottle', size = 120, className = '' }) {
  const id = useId().replace(/:/g, '');
  const shade = `url(#sh${id})`;
  const defs = (
    <defs>
      <linearGradient id={`sh${id}`} x1="0" x2="1">
        <stop offset="0" stopColor="#000" stopOpacity=".18" />
        <stop offset=".35" stopColor="#fff" stopOpacity=".22" />
        <stop offset=".6" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".22" />
      </linearGradient>
    </defs>
  );
  const label = (x, y, w, h) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill="#fff" opacity=".9" />
      <circle cx={x + w / 2} cy={y + h / 2} r={Math.min(w, h) * 0.26} fill={color} />
    </>
  );

  return (
    <svg className={className} width={size} height={size * 1.35} viewBox="0 0 100 135" role="img" aria-hidden="true">
      {defs}
      <ellipse cx="50" cy="130" rx="30" ry="4" fill="#000" opacity=".12" />
      {kind === 'bottle' && (
        <g>
          <rect x="41" y="4" width="18" height="10" rx="3" fill="#1f2a24" />
          <path d="M43 14h14v16c0 8 13 12 13 28v62a8 8 0 01-8 8H38a8 8 0 01-8-8V58c0-16 13-20 13-28z" fill={color} />
          {label(30, 66, 40, 34)}
          <path d="M43 14h14v16c0 8 13 12 13 28v62a8 8 0 01-8 8H38a8 8 0 01-8-8V58c0-16 13-20 13-28z" fill={shade} />
        </g>
      )}
      {kind === 'can' && (
        <g>
          <rect x="27" y="14" width="46" height="112" rx="8" fill={color} />
          <rect x="27" y="14" width="46" height="9" rx="4" fill="#d6dbd8" />
          <rect x="27" y="117" width="46" height="9" rx="4" fill="#d6dbd8" />
          <ellipse cx="50" cy="14" rx="23" ry="4" fill="#eef1ef" />
          {label(27, 46, 46, 44)}
          <rect x="27" y="14" width="46" height="112" rx="8" fill={shade} />
        </g>
      )}
      {kind === 'carton' && (
        <g>
          <path d="M26 34l24-26 24 26z" fill={color} opacity=".75" />
          <rect x="26" y="34" width="48" height="92" rx="3" fill={color} />
          {label(26, 56, 48, 46)}
          <rect x="26" y="34" width="48" height="92" rx="3" fill={shade} />
          <rect x="44" y="8" width="12" height="6" rx="2" fill="#fff" opacity=".8" />
        </g>
      )}
    </svg>
  );
}

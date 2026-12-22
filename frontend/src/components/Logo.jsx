export default function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0d1b3d" stroke="#d6a431" strokeWidth="2" />
      <path d="M10 8v16M22 8v16M10 16h12" stroke="#d6a431" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

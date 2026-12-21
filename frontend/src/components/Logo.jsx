export default function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0b6e4f" />
      <path d="M16 5.5c-1.2 4.6-5.8 6.8-5.8 12.2a5.8 5.8 0 0011.6 0c0-5.4-4.6-7.6-5.8-12.2z" fill="#f4a300" />
      <path d="M16 12c-.6 2.4-2.6 3.6-2.6 6.4a2.6 2.6 0 005.2 0c0-2.8-2-4-2.6-6.4z" fill="#fff6dc" />
    </svg>
  );
}

// The ARGUS mark: a shield holding a peacock "eye" (Argus's eyes ended up on the peacock's tail).
// `onDark` swaps the shield to white for dark backgrounds.
export function LogoMark({ className = 'size-8', onDark = false }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M32 4 L54 12 V30 C54 45 44 55 32 60 C20 55 10 45 10 30 V12 Z" fill={onDark ? '#ffffff' : '#10202a'} />
      <path d="M32 17 C41 24 45 31 45 37 C45 44 39 49 32 49 C25 49 19 44 19 37 C19 31 23 24 32 17 Z" fill="#12757c" />
      <ellipse cx="32" cy="37.5" rx="7.5" ry="8.5" fill="#d9b44a" />
      <ellipse cx="32" cy="38.5" rx="4.6" ry="5.4" fill="#083a3f" />
    </svg>
  );
}

export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark className="size-7" />
      <span className="display text-[1.35rem] tracking-[0.06em]" style={{ fontStretch: '110%' }}>
        ARGUS
      </span>
    </span>
  );
}

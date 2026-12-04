export default function TanaminLogo({
  className = '',
  compact = false,
  inverse = false,
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 ${
        inverse
          ? 'border border-transparent bg-transparent shadow-none'
          : 'border border-[#E6E1D6] bg-white shadow-xs'
      } ${className}`}
    >
      <svg
        width={compact ? 22 : 26}
        height={compact ? 22 : 26}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16 28V13"
          stroke={inverse ? '#F5F4EE' : '#1E4D2B'}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M16 14C16 8.5 11.4 5 5 5C5 11.4 8.5 16 16 16"
          fill={inverse ? '#F5F4EE' : '#1E4D2B'}
        />
        <path
          d="M16 13C16 8.2 20.4 5 27 5C27 11 23.2 15 16 15"
          fill={inverse ? '#B8D7A8' : '#3C8D4F'}
        />
        <circle
          cx="16"
          cy="27.5"
          r="2"
          fill={inverse ? '#F5F4EE' : '#1E4D2B'}
        />
      </svg>
      <span
        className={`font-display text-lg font-extrabold tracking-tight ${
          inverse ? 'text-[#F5F4EE]' : 'text-[#1E4D2B]'
        }`}
      >
        Tanamin
      </span>
    </span>
  );
}

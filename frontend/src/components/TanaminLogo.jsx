export default function TanaminLogo({ className = '', compact = false }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-xl border border-[#E6E1D6] bg-white px-3 py-1.5 shadow-xs ${className}`}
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
          stroke="#1E4D2B"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M16 14C16 8.5 11.4 5 5 5C5 11.4 8.5 16 16 16"
          fill="#1E4D2B"
        />
        <path
          d="M16 13C16 8.2 20.4 5 27 5C27 11 23.2 15 16 15"
          fill="#3C8D4F"
        />
        <circle cx="16" cy="27.5" r="2" fill="#1E4D2B" />
      </svg>
      <span className="font-display text-lg font-extrabold tracking-tight text-[#1E4D2B]">
        Tanamin
      </span>
    </span>
  );
}

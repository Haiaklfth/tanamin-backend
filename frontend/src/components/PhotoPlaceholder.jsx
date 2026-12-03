import { Camera, Image as ImageIcon, Package, Sprout, Wheat } from 'lucide-react';

const ICON_MAP = {
  sprout: Sprout,
  wheat: Wheat,
  package: Package,
  camera: Camera,
  image: ImageIcon,
};

export default function PhotoPlaceholder({
  tone = 'warm',
  icon = 'sprout',
  label = '',
  className = '',
  iconClassName = 'h-7 w-7',
  compact = false,
}) {
  const Icon = ICON_MAP[icon] || Sprout;
  const bgClass =
    tone === 'green'
      ? 'bg-[#E6EDE8] text-[#1E4D2B]/55'
      : 'bg-[#EAE5DC] text-[#1E4D2B]/50';

  return (
    <div
      className={`flex flex-col items-center justify-center border border-[#E6E1D6] ${bgClass} ${className}`}
      aria-label={label || 'Placeholder foto produk pertanian'}
    >
      <Icon className={iconClassName} strokeWidth={1.6} />
      {label && !compact && (
        <span className="mt-2 max-w-[85%] truncate text-[11px] font-medium tracking-wide text-[#5A655D]">
          {label}
        </span>
      )}
    </div>
  );
}

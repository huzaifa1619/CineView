/** CineView film-reel / clapperboard brand logo — matches the reference screenshots */
export default function BrandLogo({ size = 'md', showText = true }) {
  const sizes = {
    sm: { icon: 28, font: 'text-lg' },
    md: { icon: 36, font: 'text-2xl' },
    lg: { icon: 48, font: 'text-3xl' },
  };
  const { icon, font } = sizes[size] || sizes.md;

  return (
    <div className="flex items-center gap-2 select-none">
      {/* Clapperboard / film reel SVG icon */}
      <svg
        width={icon}
        height={icon}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Outer ring */}
        <circle cx="24" cy="24" r="22" stroke="#E50914" strokeWidth="3" />
        {/* Inner circle */}
        <circle cx="24" cy="24" r="10" fill="#E50914" />
        <circle cx="24" cy="24" r="4"  fill="#080808" />
        {/* Spokes */}
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const rad   = (deg * Math.PI) / 180;
          const x1    = 24 + 10 * Math.cos(rad);
          const y1    = 24 + 10 * Math.sin(rad);
          const x2    = 24 + 21 * Math.cos(rad);
          const y2    = 24 + 21 * Math.sin(rad);
          return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#E50914" strokeWidth="2.5" strokeLinecap="round" />;
        })}
      </svg>
      {showText && (
        <span className={`font-bold tracking-tight ${font}`} style={{ letterSpacing: '-0.02em' }}>
          <span className="text-white">Cine</span>
          <span style={{ color: '#E50914' }}>View</span>
        </span>
      )}
    </div>
  );
}

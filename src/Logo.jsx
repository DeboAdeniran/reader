// READER mark: three capsules around a triangle, each trailing off like a turning page.
export default function Logo({ size = 96, animate = false }) {
  return (
    <svg className={animate ? 'logo anim' : 'logo'} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="rg" gradientUnits="userSpaceOnUse" x1="26" y1="0" x2="58" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity=".06" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      {[0, 120, 240].map((r) => (
        <g key={r} transform={`rotate(${r} 50 50)`}>
          <path className="arm" d="M58 69H26" pathLength="1" stroke="url(#rg)" strokeWidth="13" strokeLinecap="round" fill="none" />
        </g>
      ))}
    </svg>
  )
}

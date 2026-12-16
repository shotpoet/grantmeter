import logo from '../assets/logo.svg?no-inline'

export function Logo({ size = 32, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <svg
      role="img"
      aria-label="Grantmeter"
      className="shrink-0"
      width={compact ? size : (size * 973) / 240}
      height={size}
      viewBox={compact ? '-20 0 240 240' : '0 0 973 240'}
      fill="currentColor"
    >
      <use href={`${logo}#mark`} />
      {!compact && <use href={`${logo}#wordmark`} />}
    </svg>
  )
}

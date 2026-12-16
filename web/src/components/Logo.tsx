import logo from '../assets/logo.svg?no-inline'

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg role="img" aria-label="Grantmeter" className="shrink-0" width={size} height={size} viewBox="-20 0 240 240" fill="currentColor">
      <use href={`${logo}#mark`} />
    </svg>
  )
}

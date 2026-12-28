import './break-icon.css'

type BreakIconProps = {
  direction: 'out' | 'in'
  completed?: boolean
}

export default function BreakIcon({ direction, completed = false }: BreakIconProps) {
  return (
    <svg
      className={`break-icon break-icon--${direction}${completed ? ' break-icon--completed' : ''}`}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <g className="break-icon__steam">
        <path d="M5 7c-2-2 2-2 0-4" />
        <path d="M9 7c-2-2 2-2 0-4" />
      </g>
      <path className="break-icon__cup" d="M2 10h10v6a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-6Z" />
      <path d="M12 11h1a2 2 0 0 1 0 4h-1M1 22h13" />
      {completed ? (
        <path d="m15 12 2 2 5-5" />
      ) : (
        <g className="break-icon__arrow">
          <path d={direction === 'out' ? 'M15 11h7m-3-3 3 3-3 3' : 'M22 11h-7m3-3-3 3 3 3'} />
        </g>
      )}
    </svg>
  )
}

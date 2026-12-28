import './permit-icon.css'

type PermitIconProps = {
  direction: 'out' | 'in'
  completed?: boolean
}

/** A permission pass and a moving arrow through a gate. */
export default function PermitIcon({ direction, completed = false }: PermitIconProps) {
  return (
    <svg
      className={`permit-icon permit-icon--${direction}${completed ? ' permit-icon--completed' : ''}`}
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
      <path d="M3 20V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2M17 17v3M2 21h16" />
      <path className="permit-icon__pass" d="M6 6h5v3H6z" />
      <path className="permit-icon__gate" d="M6 20V12h4v8" />
      {completed ? (
        <path d="m14 12 3 3 5-6" />
      ) : (
        <g className="permit-icon__arrow">
          <path d={direction === 'out' ? 'M13 12h9m-3-3 3 3-3 3' : 'M22 12h-9m3-3-3 3 3 3'} />
        </g>
      )}
    </svg>
  )
}

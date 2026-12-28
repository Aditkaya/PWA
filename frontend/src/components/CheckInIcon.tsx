/** A door and an incoming arrow, drawn separately for the check-in animation. */
export default function CheckInIcon({ completed = false }: { completed?: boolean }) {
  return (
    <svg
      className="check-in-icon"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path className="check-in-icon__frame" d="M12 4h7a1 1 0 0 1 1 1v15h-8" />
      <path className="check-in-icon__door" d="M12 4l5 2v12l-5 2V4Z" />
      {completed ? (
        <path d="m3 12 3 3 5-6" />
      ) : (
        <g className="check-in-icon__arrow">
          <path d="M2 12h11m-4-4 4 4-4 4" />
        </g>
      )}
    </svg>
  )
}

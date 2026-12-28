/** A door with an outgoing arrow for the check-out action. */
export default function CheckOutIcon({ completed = false }: { completed?: boolean }) {
  return (
    <svg
      className="check-out-icon"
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
      <path d="M12 4H5a1 1 0 0 0-1 1v15h8" />
      <path className="check-out-icon__door" d="M12 4 7 6v12l5 2V4Z" />
      {completed ? (
        <path d="m14 12 3 3 5-6" />
      ) : (
        <g className="check-out-icon__arrow">
          <path d="M11 12h11m-4-4 4 4-4 4" />
        </g>
      )}
    </svg>
  )
}

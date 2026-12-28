import './sick-leave-icon.css'

export default function SickLeaveIcon() {
  return (
    <svg
      className="sick-leave-icon"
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
      <path className="sick-leave-icon__paper" d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
      <path d="M14 3v6h6M8 17h8" />
      <g className="sick-leave-icon__medical">
        <circle className="sick-leave-icon__halo" cx="10" cy="10" r="4" stroke="none" />
        <path d="M10 7v6M7 10h6" />
      </g>
    </svg>
  )
}

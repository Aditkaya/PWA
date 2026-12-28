import './half-day-leave-icon.css'

export default function HalfDayLeaveIcon() {
  return (
    <svg
      className="half-day-leave-icon"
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
      <path className="half-day-leave-icon__half" d="M12 3a9 9 0 0 1 0 18V3Z" stroke="none" />
      <circle cx="12" cy="12" r="9" />
      <path d="M12 5v1M19 12h-1M12 19v-1M5 12h1" />
      <path className="half-day-leave-icon__hour" d="M12 12 9 10" />
      <path className="half-day-leave-icon__minute" d="M12 12V7" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

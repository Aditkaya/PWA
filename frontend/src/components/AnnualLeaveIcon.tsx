import './annual-leave-icon.css'

export default function AnnualLeaveIcon() {
  return (
    <svg
      className="annual-leave-icon"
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
      <g className="annual-leave-icon__sun">
        <circle cx="18" cy="6" r="2.5" />
        <path d="M18 1v1M18 10v1M13 6h1M22 6h1M14.5 2.5l.7.7M20.8 8.8l.7.7M14.5 9.5l.7-.7M20.8 3.2l.7-.7" />
      </g>
      <g className="annual-leave-icon__suitcase">
        <path d="M6 10V8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2" />
        <rect className="annual-leave-icon__body" x="2" y="10" width="14" height="11" rx="2" />
        <path d="M6 10v11M12 10v11M5 21v1M13 21v1" />
      </g>
    </svg>
  )
}

import './workflow-icon.css'

type WorkflowIconProps = {
  kind: 'forgot' | 'overtime' | 'approval' | 'admin'
}

export default function WorkflowIcon({ kind }: WorkflowIconProps) {
  return (
    <svg className={`workflow-icon workflow-icon--${kind}`} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {kind === 'forgot' && (
        <>
          <circle className="workflow-icon__surface" cx="12" cy="12" r="6" />
          <path d="M12 8v4l3 2" />
          <g className="workflow-icon__reminder">
            <path d="M4.2 6.5A9.5 9.5 0 1 1 3 15M4.2 2.5v4h-4" />
          </g>
        </>
      )}
      {kind === 'overtime' && (
        <>
          <path className="workflow-icon__surface" d="M10 21H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3M3 8h17" />
          <path d="M7 2v4M16 2v4M7 12h2M7 16h2" />
          <circle cx="17" cy="17" r="5" />
          <path className="workflow-icon__clock-hand" d="M17 17v-3" />
          <path d="m17 17 2 1" />
        </>
      )}
      {kind === 'approval' && (
        <>
          <rect className="workflow-icon__surface" x="4" y="4" width="16" height="18" rx="2" />
          <rect x="8" y="2" width="8" height="4" rx="1" fill="currentColor" fillOpacity="0.15" />
          <path d="M8 18h8" />
          <path className="workflow-icon__check" pathLength="1" d="m8 11 3 3 5-5" />
        </>
      )}
      {kind === 'admin' && (
        <>
          <path className="workflow-icon__surface" d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5l8-3Z" />
          <g className="workflow-icon__gear">
            <path d="M12 6v2M12 16v2M6 12h2M16 12h2M7.8 7.8l1.4 1.4M14.8 14.8l1.4 1.4M7.8 16.2l1.4-1.4M14.8 9.2l1.4-1.4" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="12" cy="12" r="1.5" />
          </g>
        </>
      )}
    </svg>
  )
}

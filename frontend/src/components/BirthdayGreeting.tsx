import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useAuthStore } from '../store/auth.store'
import api from '../services/axios'
import './BirthdayGreeting.css'

interface BirthdayData {
  show: boolean
  can_preview: boolean
  name: string | null
  date: string
}

export default function BirthdayGreeting({ onPreviewAccess }: { onPreviewAccess: (allowed: boolean) => void }) {
  const userId = useAuthStore(state => state.user?.id)
  const [data, setData] = useState<BirthdayData | null>(null)
  const displayedKey = useRef('')
  const dismissedKey = useRef('')

  useEffect(() => {
    setData(null)
    onPreviewAccess(false)
    if (!userId) return
    let active = true
    const refresh = () => {
      // Keep today's card mounted so background checks do not replay its entrance.
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date())
      setData(previous => previous?.date === today ? previous : null)
      api.get('/birthday').then(response => {
        if (active) {
          const next: BirthdayData = response.data.data
          const key = `birthday-seen:${userId}:${next.date}`
          let seen = false
          try { seen = localStorage.getItem(key) === '1' } catch { /* In-memory tracking still applies. */ }
          const show = next.show && dismissedKey.current !== key && (!seen || displayedKey.current === key)
          if (show) displayedKey.current = key
          setData({ ...next, show })
          onPreviewAccess(next.can_preview === true)
        }
      }).catch(() => { /* Greeting must not prevent use of the dashboard. */ })
    }
    refresh()
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [userId, onPreviewAccess])

  useEffect(() => {
    if (!data?.show || !userId) return
    try { localStorage.setItem(`birthday-seen:${userId}:${data.date}`, '1') } catch { /* Storage may be unavailable. */ }
  }, [data, userId])

  return data?.show && data.name ? <BirthdayPreview name={data.name} preview={false} onClose={() => {
    dismissedKey.current = `birthday-seen:${userId}:${data.date}`
    setData({ ...data, show: false })
  }} /> : null
}

function BirthdayCard({ name }: { name: string }) {
  return <section className="birthday-card" aria-label={`Ucapan ulang tahun untuk ${name}`}>
    <div className="birthday-card-ornament" aria-hidden="true">✦ <span>✧</span> ✦</div>
    <div className="birthday-card-eyebrow">HARI ISTIMEWA UNTUK ANDA</div>
    <h2>SELAMAT ULANG TAHUN!</h2>
    <div className="birthday-card-divider" aria-hidden="true">✦</div>
    <p>Keluarga besar <strong>PT ALEXINDO YAKINPRIMA</strong> mengucapkan selamat ulang tahun kepada <strong>{name}</strong>.</p>
    <p>Semoga senantiasa diberikan kesehatan, kebahagiaan, kesuksesan, dan semangat dalam berkarya.</p>
    <p className="birthday-card-signature"><strong>Salam hangat,<br />Manajemen PT ALEXINDO YAKINPRIMA</strong></p>
  </section>
}

export function BirthdayPreview({ name, onClose, preview = true }: { name: string; onClose: () => void; preview?: boolean }) {
  const [animationKey, setAnimationKey] = useState(0)
  return createPortal(<div className="birthday-preview-overlay" onKeyDown={event => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab') {
        const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button')
        const first = buttons[0]
        const last = buttons[buttons.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }}>
      <div key={animationKey} className="birthday-preview-dialog" role="dialog" aria-modal="true" aria-label={preview ? 'Pratinjau kartu ulang tahun' : 'Kartu ucapan ulang tahun'}>
        <div className="birthday-preview-heading"><span>{preview ? 'Pratinjau khusus tim IT' : 'Ucapan ulang tahun'}</span><button type="button" className="birthday-close" aria-label="Tutup kartu ucapan" autoFocus onClick={onClose}><X size={18} aria-hidden="true" /></button></div>
        <BirthdayCard name={name} />
        {preview && <button type="button" className="birthday-replay" onClick={() => setAnimationKey(value => value + 1)}>Putar ulang animasi</button>}
      </div>
    </div>, document.body)
}

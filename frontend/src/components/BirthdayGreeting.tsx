import { useEffect, useState } from 'react'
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
          setData(response.data.data)
          onPreviewAccess(response.data.data.can_preview === true)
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

  return data?.show && data.name ? <BirthdayCard name={data.name} /> : null
}

function BirthdayCard({ name }: { name: string }) {
  return <section className="birthday-card" aria-label={`Ucapan ulang tahun untuk ${name}`}>
    <h2>SELAMAT ULANG TAHUN!</h2>
    <h3>{name}</h3>
    <p>Keluarga besar <strong>PT ALEXINDO YAKINPRIMA</strong> mengucapkan selamat ulang tahun kepada <strong>{name}</strong>.</p>
    <p>Semoga senantiasa diberikan kesehatan, kebahagiaan, kesuksesan, dan semangat dalam berkarya.</p>
    <p className="birthday-card-signature"><strong>Salam hangat,<br />Manajemen PT ALEXINDO YAKINPRIMA</strong></p>
  </section>
}

export function BirthdayPreview({ name, onClose }: { name: string; onClose: () => void }) {
  const [animationKey, setAnimationKey] = useState(0)
  return <div className="birthday-preview-overlay" onKeyDown={event => {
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
      <div className="birthday-preview-dialog" role="dialog" aria-modal="true" aria-label="Pratinjau kartu ulang tahun">
        <div className="birthday-preview-heading"><span>Pratinjau khusus tim IT</span><button type="button" autoFocus onClick={onClose}>Tutup</button></div>
        <BirthdayCard key={animationKey} name={name} />
        <button type="button" className="birthday-replay" onClick={() => setAnimationKey(value => value + 1)}>Putar ulang animasi</button>
      </div>
    </div>
}

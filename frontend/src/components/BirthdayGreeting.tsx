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

export default function BirthdayGreeting() {
  const userId = useAuthStore(state => state.user?.id)
  const [data, setData] = useState<BirthdayData | null>(null)
  const [previewName, setPreviewName] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setData(null)
    setPreviewName(null)
    setError('')
    if (!userId) return
    let active = true
    const refresh = () => {
      // Hide yesterday's greeting before checking the server again.
      setData(null)
      api.get('/birthday').then(response => {
        if (active) setData(response.data.data)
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
  }, [userId])

  const preview = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/birthday/preview')
      setPreviewName(response.data.data.name)
    } catch {
      setError('Pratinjau gagal dimuat. Pastikan akun Anda memiliki akses tim IT dan coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  const card = (name: string) => <section className="birthday-card" aria-label={`Ucapan ulang tahun untuk ${name}`}>
    <div className="birthday-card-decoration" aria-hidden="true">🎉 🎂 🎈</div>
    <h2>SELAMAT ULANG TAHUN! 🎉</h2>
    <h3>{name}</h3>
    <p>Keluarga besar <strong>PT ALEXINDO YAKINPRIMA</strong> mengucapkan selamat ulang tahun kepada <strong>{name}</strong>.</p>
    <p>Semoga senantiasa diberikan kesehatan, kebahagiaan, kesuksesan, dan semangat dalam berkarya.</p>
    <p className="birthday-card-signature"><strong>Salam hangat,<br />Manajemen PT ALEXINDO YAKINPRIMA</strong></p>
  </section>

  return <>
    {data?.show && data.name && card(data.name)}
    {data?.can_preview && <div className="birthday-preview-tools">
      <button type="button" onClick={preview} disabled={loading}>{loading ? 'Memuat kartu...' : '🎂 Pratinjau kartu ulang tahun (IT)'}</button>
      {error && <p role="alert">{error}</p>}
    </div>}
    {previewName && <div className="birthday-preview-overlay" onKeyDown={event => {
      if (event.key === 'Escape') setPreviewName(null)
      if (event.key === 'Tab') {
        event.preventDefault()
        event.currentTarget.querySelector('button')?.focus()
      }
    }}>
      <div className="birthday-preview-dialog" role="dialog" aria-modal="true" aria-label="Pratinjau kartu ulang tahun">
        <div className="birthday-preview-heading"><span>Pratinjau khusus tim IT</span><button type="button" autoFocus onClick={() => setPreviewName(null)}>Tutup</button></div>
        {card(previewName)}
      </div>
    </div>}
  </>
}

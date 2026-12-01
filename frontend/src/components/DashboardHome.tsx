import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth.store'
import { isDriver } from '../utils/driver'
import api from '../services/axios'
import DashboardEntrance from './DashboardEntrance'
import DriverDashboard from '../pages/DriverDashboard/DriverDashboard'

export default function DashboardHome({ driverPage = false }: { driverPage?: boolean }) {
  const { user } = useAuthStore()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!user || user.pekerjaan !== undefined) return
    let active = true
    setFailed(false)
    api.get('/profile', { params: { user_id: user.id } }).then(({ data }) => {
      if (!data.data) throw new Error('Profil tidak tersedia')
      if (!active) return
      const updated = { ...user, pekerjaan: data.data.pekerjaan ?? null, name: data.data.nama_lengkap, nik: data.data.nik }
      localStorage.setItem('user', JSON.stringify(updated))
      useAuthStore.setState({ user: updated })
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [user, attempt])

  if (user?.pekerjaan === undefined) return failed
    ? <div role="alert"><p>Gagal memuat profil karyawan.</p><button onClick={() => setAttempt(value => value + 1)}>Coba lagi</button></div>
    : <p role="status">Memuat dashboard...</p>
  const driver = isDriver(user.pekerjaan)
  if (driver && !driverPage) return <Navigate to="/dashboard-supir" replace />
  if (!driver && driverPage) return <Navigate to="/" replace />
  return driver ? <DriverDashboard /> : <DashboardEntrance />
}

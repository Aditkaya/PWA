import { Link } from 'react-router-dom'
import { Truck, UserRound, ShieldCheck, ArrowUpRight, CalendarDays, Gauge, FileCheck2, CircleCheck } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import './driver-dashboard.css'

export default function DriverDashboard() {
  const { user } = useAuthStore()
  const name = user?.name || user?.username || 'Supir'
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  const date = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
  return <div className="driver-dashboard">
    <div className="driver-page-heading">
      <div><span className="driver-eyebrow">ALEXINDO YAKINPRIMA <b>/</b> PORTAL SUPIR</span><h1>Dashboard <span>Supir</span></h1></div>
      <span className="driver-date"><CalendarDays size={16} aria-hidden="true" />{date}</span>
    </div>
    <section className="driver-hero" aria-labelledby="driver-welcome">
      <div className="driver-hero-copy">
        <span className="driver-hero-tag"><Truck size={15} aria-hidden="true" />{user?.pekerjaan || 'Supir'}</span>
        <p className="driver-greeting">Selamat datang kembali,</p>
        <h2 id="driver-welcome">{name}</h2>
        <p>Awali perjalanan dengan persiapan yang baik.<br />Keselamatan Anda adalah prioritas kami.</p>
        <Link className="driver-hero-link" to="/profile">Lihat profil saya<ArrowUpRight size={17} /></Link>
      </div>
      <div className="driver-hero-art" aria-hidden="true"><div className="driver-art-ring" /><Truck strokeWidth={1} /><span>DRIVE SAFE. ARRIVE SAFE.</span></div>
    </section>
    <div className="driver-content-grid">
      <section className="driver-card" aria-labelledby="driver-identity-title">
        <div className="driver-card-heading"><h2 id="driver-identity-title">Identitas supir</h2><UserRound size={19} aria-hidden="true" /></div>
        <div className="driver-person"><div className="driver-avatar">{initials}</div><div><h3>{name}</h3><p>{user?.pekerjaan || 'Supir'}</p></div></div>
        <dl className="driver-details">
          <div><dt>NIK karyawan</dt><dd>{user?.nik || 'Belum tersedia'}</dd></div>
          <div><dt>Username</dt><dd>{user?.username || 'Belum tersedia'}</dd></div>
        </dl>
        <Link className="driver-profile-link" to="/profile">Kelola profil<ArrowUpRight size={18} /></Link>
      </section>
      <section className="driver-card" aria-labelledby="driver-safety-title">
        <div className="driver-card-heading"><h2 id="driver-safety-title">Sebelum perjalanan</h2><ShieldCheck size={20} aria-hidden="true" /></div>
        <p className="driver-card-description">Persiapan sederhana untuk perjalanan yang aman.</p>
        <ul className="driver-safety-list">
          <li><span><Gauge size={20} /></span><div><h3>Periksa kendaraan</h3><p>Pastikan rem, ban, lampu, dan bahan bakar dalam kondisi baik.</p></div></li>
          <li><span><FileCheck2 size={20} /></span><div><h3>Siapkan dokumen</h3><p>Periksa SIM, STNK, dan kelengkapan dokumen perjalanan.</p></div></li>
          <li><span><CircleCheck size={20} /></span><div><h3>Pastikan kondisi tubuh prima</h3><p>Istirahat cukup dan selalu gunakan sabuk pengaman.</p></div></li>
        </ul>
      </section>
    </div>
    <footer className="driver-footer"><ShieldCheck size={16} aria-hidden="true" /><p>Utamakan keselamatan di setiap perjalanan.</p></footer>
  </div>
}

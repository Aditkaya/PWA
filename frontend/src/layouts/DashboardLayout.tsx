import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth.store'
import { Home, History, User, LogOut as LogOutIcon, Download, Sun, Moon, Globe, MoreVertical, ClipboardList, Ship, Warehouse, Newspaper, Anchor, RefreshCw, Disc } from 'lucide-react'
import { usePWAInstall } from '../hooks/usePWAInstall'
import { useState, useEffect, useRef } from 'react'
import { useLangStore } from '../store/lang.store'
import { useModeStore } from '../store/mode.store'
import { translations } from '../utils/translations'
import { useToast } from '../contexts/ToastContext'
import FaceRegistrationModal from '../components/FaceRegistrationModal'
import BirthdayGreeting, { BirthdayPreview } from '../components/BirthdayGreeting'
import api from '../services/axios'
import Snowfall from '../components/Snowfall'
import { isDriver } from '../utils/driver'
import { readApiJson } from '../utils/apiResponse'
import { FileText } from 'lucide-react'

export default function DashboardLayout() {
  const { logout } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const { isInstallable, promptInstall } = usePWAInstall()
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'dark')
  
  const { lang, toggleLang } = useLangStore()
  const { isOvertimeMode, toggleOvertimeMode } = useModeStore()
  const t = translations[lang]
  const { showToast } = useToast()

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [canPreviewBirthday, setCanPreviewBirthday] = useState(false)
  const [birthdayPreview, setBirthdayPreview] = useState<{ userId: number; name: string } | null>(null)
  const [loadingBirthdayPreview, setLoadingBirthdayPreview] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const [userGroup, setUserGroup] = useState('')
  const [userPekerjaan, setUserPekerjaan] = useState('')
  const [, setIsSupervisor] = useState(false)
  const [featurePermissions, setFeaturePermissions] = useState<Record<string, boolean> | null>(null)
  const [showFaceRegistration, setShowFaceRegistration] = useState(false)
  const [isClearingCache, setIsClearingCache] = useState(false)
  
  const { user } = useAuthStore()
  const driver = isDriver(user?.pekerjaan) || isDriver(userPekerjaan)

  const openBirthdayPreview = async () => {
    if (!user || loadingBirthdayPreview) return
    setLoadingBirthdayPreview(true)
    try {
      const response = await api.get('/birthday/preview')
      setBirthdayPreview({ userId: user.id, name: response.data.data.name })
      setIsMenuOpen(false)
    } catch {
      showToast('Pratinjau gagal dimuat. Pastikan akun Anda memiliki akses tim IT dan coba lagi.', 'error')
    } finally {
      setLoadingBirthdayPreview(false)
    }
  }

  const fetchProfile = () => {
    if (user?.id) {
      // Baca dari cached_profile dulu agar fitur (seperti toggle Mode Lembur) tetap bisa diakses saat offline
      try {
        const cached = localStorage.getItem('cached_profile');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed) {
            setUserGroup(parsed.grup || '');
            setUserPekerjaan(parsed.pekerjaan || '');
            setIsSupervisor(parsed.is_supervisor || false);
            setFeaturePermissions(parsed.feature_permissions || {});
            setShowFaceRegistration(parsed.is_face_verified === false && !isDriver(user.pekerjaan ?? parsed.pekerjaan));
          }
        }
      } catch {}

      fetch(`/api/profile?user_id=${user.id}`)
        .then(readApiJson)
        .then(data => {
          if (data.data) {
            setUserGroup(data.data.grup || '')
            setUserPekerjaan(data.data.pekerjaan || '')
            setIsSupervisor(data.data.is_supervisor || false)
            setFeaturePermissions(data.data.feature_permissions || {})
            try {
              localStorage.setItem('cached_profile', JSON.stringify(data.data));
            } catch {}
            
            if (data.data.is_face_verified === false && !isDriver(data.data.pekerjaan)) {
              setShowFaceRegistration(true)
            } else {
              setShowFaceRegistration(false)
            }
          }
        })
        .catch(err => console.error(err))
    }
  }

  useEffect(() => {
    fetchProfile()
  }, [user])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  const handleClearAppCache = async () => {
    if (isClearingCache) return
    setIsClearingCache(true)
    setIsMenuOpen(false)
    try {
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)))
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        await Promise.all(registrations.map(async registration => {
          try { await registration.update() } catch { /* offline OK */ }
        }))
      }
      showToast(t.cacheCleared || 'Cache berhasil dibersihkan', 'success')
      window.setTimeout(() => window.location.reload(), 700)
    } catch (error) {
      console.error('Failed to clear application cache', error)
      showToast(t.cacheClearFailed || 'Gagal membersihkan cache', 'error')
      setIsClearingCache(false)
    }
  }
  
  return (
    <div className={`layout-container${driver ? ' driver-layout' : ''}`}>
      <Snowfall />
      <header className="navbar" style={{ position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img src="/logo.png" alt="Logo" style={{ height: '42px', objectFit: 'contain' }} />
          <h2 style={{ fontSize: '1.1rem', lineHeight: '1.2' }}>ALEXINDO YAKINPRIMA</h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {isInstallable && (
            <button 
              onClick={promptInstall}
              className="fade-in"
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                background: 'rgba(56, 189, 248, 0.1)', 
                color: 'var(--accent-color)', 
                border: '1px solid rgba(56, 189, 248, 0.2)',
                padding: '6px 14px', borderRadius: '20px', 
                fontSize: '0.85rem', fontWeight: 600,
                cursor: 'pointer', transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--accent-color)';
                e.currentTarget.style.color = 'white';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(56, 189, 248, 0.1)';
                e.currentTarget.style.color = 'var(--accent-color)';
              }}
            >
              <Download size={14} /> Install
            </button>
          )}

          <div style={{ position: 'relative' }} ref={menuRef}>
            <button 
              className="header-logout-btn" 
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              title="Menu"
            >
              <MoreVertical size={20} strokeWidth={1.5} />
            </button>
            
            {isMenuOpen && (
              <div 
                style={{ 
                  position: 'absolute', top: '100%', right: 0, marginTop: '8px',
                  background: 'var(--panel-bg)', backdropFilter: 'blur(20px)',
                  border: '1px solid var(--glass-border)', borderRadius: '12px',
                  padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px',
                  minWidth: '180px', zIndex: 1000, boxShadow: '0 10px 40px var(--shadow-dark)'
                }}
                className="fade-in"
              >
                <button 
                  onClick={() => { toggleLang(); setIsMenuOpen(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <Globe size={18} /> 
                  <span>{lang === 'id' ? 'English' : 'Bahasa Indonesia'}</span>
                </button>
                <button 
                  onClick={() => { toggleTheme(); setIsMenuOpen(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                  <span>{theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}</span>
                </button>
                {!driver && <>
                <button 
                  onClick={() => { 
                    setIsMenuOpen(false);
                    if (!userGroup.toUpperCase().includes('LEMBUR')) {
                      showToast('Mode Lembur terkunci: Karyawan tidak terdaftar di Grup Lembur.', 'error');
                      return;
                    }
                    toggleOvertimeMode(); 
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: isOvertimeMode ? '#f2d49b' : 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500, opacity: userGroup.toUpperCase().includes('LEMBUR') ? 1 : 0.5 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <History size={18} />
                  <span>{isOvertimeMode ? t.overtimeMode : t.normalMode}</span>
                </button>

                {(!featurePermissions || featurePermissions['stowage_plan'] !== false) && (
                  <button
                    onClick={() => { navigate('/stowage-plan'); setIsMenuOpen(false); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Ship size={18} />
                    <span>Stowage Plan</span>
                  </button>
                )}

                {(!featurePermissions || featurePermissions['denah_gudang'] !== false) && (
                  <button
                    onClick={() => { navigate('/denah-gudang'); setIsMenuOpen(false); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Warehouse size={18} />
                    <span>Denah Gudang</span>
                  </button>
                )}

                {(!featurePermissions || featurePermissions['tire_tread_pattern'] !== false) && (
                  <button
                    onClick={() => { navigate('/tire-tread-pattern'); setIsMenuOpen(false); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Disc size={18} />
                    <span>Tire Tread Pattern</span>
                  </button>
                )}

                {(!featurePermissions || featurePermissions['gerak_voyage'] !== false) && (
                  <button
                    onClick={() => { navigate('/gerak-voyage'); setIsMenuOpen(false); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Anchor size={18} />
                    <span>Tanggal Gerak Voyage</span>
                  </button>
                )}

                </>}

                {!driver && (!featurePermissions || featurePermissions['amprahan'] !== false) && (
                  <>
                    {!driver && <button
                      onClick={() => { navigate('/amprahan'); setIsMenuOpen(false); }}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <ClipboardList size={18} />
                      <span>Permintaan Amprahan</span>
                    </button>}
                    <button 
                      onClick={() => { navigate('/amprahan/tanda-terima'); setIsMenuOpen(false); }}
                      style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <ClipboardList size={18} />
                      <span>Tanda Terima Amprahan</span>
                    </button>
                  </>
                )}

                {!driver && (!featurePermissions || featurePermissions['tanda_terima_asset'] !== false) && (
                  <button
                    onClick={() => { navigate('/tanda-terima-asset'); setIsMenuOpen(false); }}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <ClipboardList size={18} />
                    <span>Tanda Terima Asset</span>
                  </button>
                )}

                {canPreviewBirthday && <button
                  type="button"
                  onClick={openBirthdayPreview}
                  disabled={loadingBirthdayPreview}
                  style={{ padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: loadingBirthdayPreview ? 'wait' : 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                  onMouseEnter={event => { event.currentTarget.style.background = 'var(--glass-bg)' }}
                  onMouseLeave={event => { event.currentTarget.style.background = 'transparent' }}
                >
                  {loadingBirthdayPreview ? 'Memuat kartu...' : 'Pratinjau kartu ulang tahun (IT)'}
                </button>}
                <hr style={{ border: 'none', borderTop: '1px solid rgba(255,255,255,0.1)', margin: '4px 0' }} />
                <button 
                  onClick={handleClearAppCache}
                  disabled={isClearingCache}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: isClearingCache ? 'wait' : 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500, opacity: isClearingCache ? 0.6 : 1 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--glass-bg)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <RefreshCw size={18} className={isClearingCache ? 'cache-icon-spinning' : ''} />
                  <span>{isClearingCache ? (t.clearingCache || 'Membersihkan...') : (t.clearAppCache || 'Bersihkan Cache')}</span>
                </button>
                <button 
                  onClick={() => { logout(); setIsMenuOpen(false); }}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <LogOutIcon size={18} />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="main-content page-enter" key={location.pathname}>
        <BirthdayGreeting key={user?.id} onPreviewAccess={setCanPreviewBirthday} />
        <Outlet context={{ openFaceRegistration: () => setShowFaceRegistration(true), featurePermissions }} />
      </main>
      <nav className="bottom-nav">
        <button 
          className={`nav-item ${['/', '/dashboard-supir'].includes(location.pathname) ? 'active' : ''}`}
          onClick={() => navigate('/')}
        >
          <Home size={22} />
          <span>{t.home}</span>
        </button>
        {driver && <button className={`nav-item ${location.pathname === '/surat-jalan' ? 'active' : ''}`} onClick={() => navigate('/surat-jalan')}>
          <FileText size={22} />
          <span>Surat Jalan</span>
        </button>}
        {!driver && <button
          className={`nav-item ${location.pathname === '/history' ? 'active' : ''}`}
          onClick={() => navigate('/history')}
        >
          <History size={22} />
          <span>{t.history}</span>
        </button>}
        <button 
          className={`nav-item ${location.pathname === '/profile' ? 'active' : ''}`}
          onClick={() => navigate('/profile')}
        >
          <User size={22} />
          <span>{t.profile}</span>
        </button>
        {featurePermissions?.['berita'] === true && (
          <button 
            className={`nav-item ${location.pathname.startsWith('/berita') ? 'active' : ''}`}
            onClick={() => navigate('/berita')}
          >
            <Newspaper size={22} />
            <span>Berita</span>
          </button>
        )}
      </nav>

      {birthdayPreview?.userId === user?.id && birthdayPreview && <BirthdayPreview name={birthdayPreview.name} onClose={() => setBirthdayPreview(null)} />}
      {/* Mandatory Face Registration Modal */}
      <FaceRegistrationModal 
        isOpen={showFaceRegistration && !isDriver(user?.pekerjaan) && !isDriver(userPekerjaan)}
        onSuccess={() => {
          setShowFaceRegistration(false);
          fetchProfile(); // Refresh profile to get the face_verification_url
        }} 
        onClose={() => {
          setShowFaceRegistration(false);
        }}
      />
    </div>
  )
}

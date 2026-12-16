import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router-dom'

import Cropper from 'react-easy-crop'
import getCroppedImg from '../../utils/cropImage'
import { User, Mail, Briefcase, Phone, MapPin, Key, ChevronRight, Loader2, Camera, X, Save, Eye, EyeOff, Lock, Trash2, Scan, Bell, Clock, AlarmClock, CheckCircle2, ShieldCheck, RefreshCw, Settings, ArrowLeft } from 'lucide-react'
import LocationStatus from '../../components/LocationStatus'
import { useAuthStore } from '../../store/auth.store'
import { useLangStore } from '../../store/lang.store'
import { translations } from '../../utils/translations'
import { useToast } from '../../contexts/ToastContext'
import { Truck } from 'lucide-react'
import { isDriver } from '../../utils/driver'
import './EditProfile.css'

const profileFields = [
  { key: 'nama_lengkap', label: 'Nama Lengkap', type: 'text', required: true },
  { key: 'nama_panggilan', label: 'Nama Panggilan', type: 'text', required: true },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'no_hp', label: 'No. HP / WhatsApp', type: 'tel' },
  { key: 'tempat_lahir', label: 'Tempat Lahir', type: 'text' },
  { key: 'tanggal_lahir', label: 'Tanggal Lahir', type: 'date' },
  { key: 'jenis_kelamin', label: 'Jenis Kelamin', options: { L: 'Laki-laki', P: 'Perempuan' } },
  { key: 'agama', label: 'Agama', options: Object.fromEntries(
    ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Khonghucu'].map(value => [value, value]),
  ) },
  { key: 'status_perkawinan', label: 'Status Perkawinan', options: Object.fromEntries(
    ['Belum Kawin', 'Kawin', 'Cerai Hidup', 'Cerai Mati'].map(value => [value, value]),
  ) },
  { key: 'status_pajak', label: 'Status Pajak' },
  { key: 'alamat', label: 'Alamat Jalan', type: 'text' },
  { key: 'rt_rw', label: 'RT/RW', type: 'text' },
  { key: 'kelurahan', label: 'Kelurahan', type: 'text' },
  { key: 'kecamatan', label: 'Kecamatan', type: 'text' },
  { key: 'kabupaten', label: 'Kabupaten / Kota', type: 'text' },
  { key: 'provinsi', label: 'Provinsi', type: 'text' },
  { key: 'kode_pos', label: 'Kode Pos', type: 'text' },
  { key: 'alamat_lengkap', label: 'Alamat Lengkap', type: 'textarea' },
] as const

const employeeProfileGroups = [
  {
    title: 'Identitas',
    fields: [
      ['ktp', 'NIK KTP'],
      ['kk', 'Nomor Kartu Keluarga'],
    ],
  },
  {
    title: 'Data Kepegawaian',
    fields: [
      ['nik', 'NIK Karyawan'],
      ['cabang', 'Cabang'],
      ['divisi', 'Divisi'],
      ['departemen', 'Departemen'],
      ['pekerjaan', 'Pekerjaan'],
      ['posisi', 'Posisi'],
      ['penempatan', 'Penempatan'],
      ['status', 'Status Karyawan'],
      ['supervisor', 'Supervisor'],
      ['nik_supervisor', 'NIK Supervisor'],
      ['tanggal_masuk', 'Tanggal Masuk'],
      ['tanggal_masuk_sebelumnya', 'Tanggal Masuk Sebelumnya'],
      ['tanggal_akhir_kontrak', 'Tanggal Akhir Kontrak'],
      ['tanggal_berhenti', 'Tanggal Berhenti'],
      ['tanggal_berhenti_sebelumnya', 'Tanggal Berhenti Sebelumnya'],
    ],
  },
  {
    title: 'Rekening Bank',
    fields: [
      ['nama_bank', 'Nama Bank'],
      ['bank_cabang', 'Cabang Bank'],
      ['akun_bank', 'Nomor Rekening'],
      ['atas_nama', 'Nama Pemilik Rekening'],
    ],
  },
  {
    title: 'BPJS',
    fields: [
      ['jkn', 'Nomor BPJS Kesehatan / JKN'],
      ['status_jkn', 'Status JKN'],
      ['tipe_jkn', 'Tipe JKN'],
      ['no_ketenagakerjaan', 'Nomor BPJS Ketenagakerjaan'],
      ['status_bp_jamsostek', 'Status BPJS Ketenagakerjaan'],
      ['tipe_bp_jamsostek', 'Tipe BPJS Ketenagakerjaan'],
      ['cabang_bpjs', 'Cabang BPJS'],
    ],
  },
  {
    title: 'SIM dan MCU',
    fields: [
      ['no_sim', 'Nomor SIM'],
      ['sim_berlaku_mulai', 'SIM Berlaku Mulai'],
      ['sim_berlaku_sampai', 'SIM Berlaku Sampai'],
      ['plat', 'Nomor Plat'],
      ['tanggal_terbit_mcu', 'Tanggal Terbit MCU'],
      ['tanggal_akhir_mcu', 'Tanggal Akhir MCU'],
    ],
  },
] as const

type ProfileField = typeof profileFields[number]['key']
type EmployeeProfileField = typeof employeeProfileGroups[number]['fields'][number][0]
type EditProfileForm = Partial<Record<ProfileField, string>>

interface KaryawanData extends Partial<Record<ProfileField | EmployeeProfileField, string | null>> {
  nik: string
  nama_lengkap: string
  email: string
  no_hp: string
  cabang: string
  pekerjaan: string
  divisi: string
  avatar_url?: string
  avatar_updated_at?: string
  is_face_verified?: boolean
  face_verification_url?: string | null
  face_verified_at?: string | null
  feature_permissions?: Record<string, boolean>
  kendaraan?: { id: number; kode_no: string | null; nomor_polisi: string | null; merek: string | null; jenis: string | null; nickname: string | null }[]
  kendaraan_error?: boolean
}

type ModalType = 'settings' | 'location' | 'editProfile' | 'changePassword' | 'reminder' | 'faceDetail' | null

interface ReminderSettings {
  masukEnabled: boolean
  masukTime: string
  pulangEnabled: boolean
  pulangTime: string
}

export default function Profile() {
  const { user, token } = useAuthStore()
  const [profileData, setProfileData] = useState<KaryawanData | null>(null)
  const [taxStatuses, setTaxStatuses] = useState<{ nama_status: string; keterangan: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const driver = isDriver(profileData?.pekerjaan ?? user?.pekerjaan)
  const canUseReminders = !driver && (profileData !== null || user?.pekerjaan !== undefined)
  const [uploading, setUploading] = useState(false)
  const [isViewerOpen, setIsViewerOpen] = useState(false)
  const [activeModal, setActiveModal] = useState<ModalType>(null)
  const settingsDialogRef = useRef<HTMLDialogElement>(null)
  const settingsButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (activeModal === 'settings' || activeModal === 'location') {
      settingsDialogRef.current?.showModal()
    }
  }, [activeModal])
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Cropper state
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null)
  const [isCropping, setIsCropping] = useState(false)

  // Edit profile form state
  const [editForm, setEditForm] = useState<EditProfileForm>({})
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaveError, setProfileSaveError] = useState('')
  const [profileSection, setProfileSection] = useState<'personal' | 'employee'>('personal')
  const editProfileDialogRef = useRef<HTMLDialogElement>(null)
  const editProfileScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (activeModal === 'editProfile') editProfileDialogRef.current?.showModal()
  }, [activeModal])

  useEffect(() => {
    editProfileScrollRef.current?.scrollTo({ top: 0 })
  }, [profileSection])

  // Change password form state
  const [pwForm, setPwForm] = useState({ old_password: '', new_password: '', confirm_password: '' })
  const [showPw, setShowPw] = useState({ old: false, new: false, confirm: false })
  const [savingPw, setSavingPw] = useState(false)

  // Reminder state
  const REMINDER_KEY = `absen_reminder_${user?.id ?? 'guest'}`
  const loadReminder = (): ReminderSettings => {
    try {
      const raw = localStorage.getItem(REMINDER_KEY)
      if (raw) return JSON.parse(raw)
    } catch {}
    return { masukEnabled: false, masukTime: '07:30', pulangEnabled: false, pulangTime: '17:00' }
  }
  const [reminder, setReminder] = useState<ReminderSettings>(loadReminder)

  const { openFaceRegistration } = useOutletContext<{ openFaceRegistration: () => void }>()
  
  const { lang } = useLangStore()
  const t = translations[lang]
  const { showToast } = useToast()

  // ── Reminder scheduling ──────────────────────────────────────────────────
  const scheduleNotification = (type: 'masuk' | 'pulang', timeStr: string) => {
    const [hours, minutes] = timeStr.split(':').map(Number)
    const now = new Date()
    const target = new Date()
    target.setHours(hours, minutes, 0, 0)
    if (target <= now) target.setDate(target.getDate() + 1) // besok jika sudah lewat
    const delay = target.getTime() - now.getTime()
    return setTimeout(() => {
      if (Notification.permission === 'granted') {
        new Notification(type === 'masuk' ? '⏰ Pengingat Absen Masuk' : '🏠 Pengingat Absen Pulang', {
          body: type === 'masuk'
            ? `Jangan lupa absen masuk! Sekarang ${timeStr}.`
            : `Waktunya absen pulang! Sekarang ${timeStr}.`,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: `absen-${type}`,
        })
      }
    }, delay)
  }

  useEffect(() => {
    if (driver) {
      localStorage.removeItem(REMINDER_KEY)
      setReminder(previous => ({ ...previous, masukEnabled: false, pulangEnabled: false }))
    }
  }, [driver, REMINDER_KEY])

  useEffect(() => {
    if (!canUseReminders) return
    const timers: ReturnType<typeof setTimeout>[] = []
    if (reminder.masukEnabled) timers.push(scheduleNotification('masuk', reminder.masukTime))
    if (reminder.pulangEnabled) timers.push(scheduleNotification('pulang', reminder.pulangTime))
    return () => timers.forEach(clearTimeout)
  }, [reminder, canUseReminders])

  const saveReminder = (next: ReminderSettings) => {
    setReminder(next)
    localStorage.setItem(REMINDER_KEY, JSON.stringify(next))
  }

  const requestNotifPermission = async (): Promise<boolean> => {
    if (!('Notification' in window)) {
      showToast('Browser Anda tidak mendukung notifikasi.', 'error')
      return false
    }
    if (Notification.permission === 'granted') return true
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') {
      showToast('Izin notifikasi ditolak. Aktifkan di pengaturan browser.', 'error')
      return false
    }
    return true
  }



  const fetchProfile = async () => {
    if (!user?.id) return
    try {
      const response = await fetch(`/api/profile?user_id=${user.id}&include_tax_statuses=1`)
      if (response.ok) {
        const result = await response.json()
        setProfileData(result.data)
        setTaxStatuses(result.tax_statuses ?? [])
      }
    } catch (error) {
      console.error("Failed to fetch profile", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchProfile() }, [user])

  useEffect(() => {
    const handleFaceRegistered = () => {
      fetchProfile()
    }
    window.addEventListener('face-registered', handleFaceRegistered)
    return () => window.removeEventListener('face-registered', handleFaceRegistered)
  }, [])

  const openEditProfile = () => {
    setEditForm({})
    setProfileSaveError('')
    setProfileSection('personal')
    setActiveModal('editProfile')
  }

  const handleSaveProfile = async () => {
    if (!user?.id || savingProfile) return
    if (Object.keys(editForm).length === 0) {
      setActiveModal(null)
      return
    }
    setSavingProfile(true)
    setProfileSaveError('')
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` },
        body: JSON.stringify(editForm),
      })
      const result = await res.json()
      if (res.ok) {
        showToast('Profil berhasil diperbarui!', 'success')
        setActiveModal(null)
        await fetchProfile()
      } else {
        setProfileSaveError(result.message || 'Gagal memperbarui profil')
      }
    } catch {
      setProfileSaveError('Terjadi kesalahan sistem')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePassword = async () => {
    if (!user?.id) return
    if (pwForm.new_password !== pwForm.confirm_password) {
      showToast('Konfirmasi password tidak cocok', 'error')
      return
    }
    if (pwForm.new_password.length < 6) {
      showToast('Password baru minimal 6 karakter', 'error')
      return
    }
    setSavingPw(true)
    try {
      const res = await fetch('/api/profile/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id, old_password: pwForm.old_password, new_password: pwForm.new_password }),
      })
      const result = await res.json()
      if (res.ok) {
        showToast('Password berhasil diperbarui!', 'success')
        setActiveModal(null)
        setPwForm({ old_password: '', new_password: '', confirm_password: '' })
      } else {
        showToast(result.message || 'Gagal memperbarui password', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan sistem', 'error')
    } finally {
      setSavingPw(false)
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    
    // reset input so the same file can be selected again
    e.target.value = ''

    const objectUrl = URL.createObjectURL(file)
    setCropImageSrc(objectUrl)
    setIsCropping(true)
  }

  const onCropComplete = (_croppedArea: any, croppedAreaPixels: any) => {
    setCroppedAreaPixels(croppedAreaPixels)
  }

  const handleSaveCrop = async () => {
    if (!cropImageSrc || !croppedAreaPixels || !user?.id) return
    
    setUploading(true)
    setIsCropping(false)

    try {
      const croppedFile = await getCroppedImg(cropImageSrc, croppedAreaPixels)
      if (!croppedFile) throw new Error("Gagal memotong gambar")

      // 2. Upload to server
      const formData = new FormData()
      formData.append('avatar', croppedFile)
      formData.append('user_id', user.id.toString())
      
      const response = await fetch('/api/profile/upload', { method: 'POST', body: formData })
      if (response.ok) {
        const result = await response.json()
        setProfileData(prev => prev ? { ...prev, avatar_url: result.avatar_url, avatar_updated_at: new Date().toISOString() } : null)
        showToast('Foto profil berhasil diunggah', 'success')
      } else {
        const result = await response.json()
        showToast(result.message || 'Gagal mengupload foto', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan sistem', 'error')
    } finally {
      setUploading(false)
      setCropImageSrc(null)
    }
  }

  const handleDeleteAvatar = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!user?.id) return
    
    if (!window.confirm('Apakah Anda yakin ingin menghapus foto profil ini?')) return
    
    setUploading(true)
    try {
      const response = await fetch('/api/profile/avatar', { 
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: user.id })
      })
      if (response.ok) {
        setProfileData(prev => prev ? { ...prev, avatar_url: undefined, avatar_updated_at: undefined } : null)
        showToast('Foto profil berhasil dihapus', 'success')
      } else {
        const result = await response.json()
        showToast(result.message || 'Gagal menghapus foto', 'error')
      }
    } catch {
      showToast('Terjadi kesalahan sistem', 'error')
    } finally {
      setUploading(false)
    }
  }

  const isProfileLocked = () => {
    return false
  }

  const getUnlockDate = () => {
    if (!profileData?.avatar_updated_at) return ''
    const lastUpdate = new Date(profileData.avatar_updated_at)
    lastUpdate.setFullYear(lastUpdate.getFullYear() + 1)
    return lastUpdate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  const triggerUpload = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isProfileLocked()) {
      showToast(`Foto profil dikunci hingga ${getUnlockDate()}`, 'error')
      return
    }
    if (fileInputRef.current && !uploading) fileInputRef.current.click()
  }

  const handleAvatarActionClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isProfileLocked()) {
      showToast(`Foto profil dikunci hingga ${getUnlockDate()}`, 'error')
      return
    }
    
    if (profileData?.avatar_url) {
      setIsAvatarMenuOpen(!isAvatarMenuOpen)
    } else {
      triggerUpload(e)
    }
  }

  const handleAvatarClick = () => {
    if (profileData?.avatar_url) {
      setIsViewerOpen(true)
    } else {
      if (isProfileLocked()) {
        showToast(`Foto profil dikunci hingga ${getUnlockDate()}`, 'error')
        return
      }
      if (fileInputRef.current && !uploading) fileInputRef.current.click()
    }
  }

  if (loading) {
    return (
      <div className="profile-page fade-in" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <Loader2 size={32} className="animate-spin" style={{ color: 'var(--accent-color)' }} />
      </div>
    )
  }

  const name = profileData?.nama_lengkap || user?.username || t.employee
  const initials = name.substring(0, 2).toUpperCase()
  const role = profileData ? `${profileData.pekerjaan || 'Staf'} - ${profileData.divisi || 'Umum'}` : t.staffGeneral

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '11px 14px', borderRadius: '10px', border: '1px solid var(--glass-border)',
    background: 'var(--glass-bg)', color: 'var(--text-primary)', fontSize: '0.9rem',
    outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.2s',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: '0.78rem', fontWeight: 600,
    color: 'var(--text-secondary)', marginBottom: '6px', letterSpacing: '0.3px',
  }

  return (
    <div className="profile-page fade-in">
      {/* Photo Viewer Modal */}
      {isViewerOpen && profileData?.avatar_url && (
        <div className="photo-viewer-modal fade-in" onClick={() => setIsViewerOpen(false)}>
          <button className="viewer-close-btn" onClick={() => setIsViewerOpen(false)}>
            <X size={28} />
          </button>
          <img 
            src={profileData.avatar_url} 
            alt="Profile Full" 
            className="viewer-image" 
            onClick={(e) => e.stopPropagation()} 
            style={{ borderRadius: '50%', objectFit: 'cover', width: '250px', height: '250px' }}
          />
        </div>
      )}

      {/* Cropper Modal */}
      {isCropping && cropImageSrc && createPortal(
        <div style={{ position: 'fixed', inset: 0, background: '#000', zIndex: 999999, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.5)', position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}>
            <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem' }}>Sesuaikan Foto Profil</h3>
            <button onClick={() => { setIsCropping(false); setCropImageSrc(null) }} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>
              <X size={28} />
            </button>
          </div>
          
          <div style={{ flex: 1, position: 'relative' }}>
            <Cropper
              image={cropImageSrc}
              crop={crop}
              zoom={zoom}
              aspect={1}
              onCropChange={setCrop}
              onCropComplete={onCropComplete}
              onZoomChange={setZoom}
              cropShape="round"
              showGrid={false}
            />
          </div>
          
          <div style={{ padding: '24px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#111', paddingBottom: 'env(safe-area-inset-bottom, 24px)', position: 'relative', zIndex: 10 }}>
            <button 
              onClick={handleSaveCrop}
              style={{ width: '100%', padding: '14px', background: 'var(--accent-color)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 700, fontSize: '1rem', cursor: 'pointer' }}
            >
              Simpan Foto Profil
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Edit Profile Modal */}
      {activeModal === 'editProfile' && profileData && (
        <dialog
          ref={editProfileDialogRef}
          className="edit-profile-dialog"
          aria-labelledby="edit-profile-title"
          onCancel={event => {
            event.preventDefault()
            if (!savingProfile) setActiveModal(null)
          }}
        >
          <header className="edit-profile-header">
            <div className="edit-profile-heading">
              <h3 id="edit-profile-title">Edit Profil</h3>
              <button type="button" aria-label="Tutup edit profil" disabled={savingProfile} onClick={() => setActiveModal(null)}>
                <X size={22} />
              </button>
            </div>
            <div className="edit-profile-switch" role="group" aria-label="Bagian profil">
              <button type="button" aria-pressed={profileSection === 'personal'} disabled={savingProfile} onClick={() => setProfileSection('personal')}>Biodata</button>
              <button type="button" aria-pressed={profileSection === 'employee'} disabled={savingProfile} onClick={() => setProfileSection('employee')}>Data Kepegawaian</button>
            </div>
          </header>
          <div className="edit-profile-scroll" ref={editProfileScrollRef}>
            {profileSection === 'personal' ? (
              <form className="edit-profile-form" id="edit-profile-form" onSubmit={e => { e.preventDefault(); void handleSaveProfile() }}>
                {profileFields.map(field => {
                  const id = `edit-profile-${field.key}`
                  const value = editForm[field.key] ?? profileData[field.key] ?? ''
                  const props = {
                    id,
                    value: field.key === 'tanggal_lahir' ? value.slice(0, 10) : value,
                    disabled: savingProfile,
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
                      const nextValue = e.target.value
                      setEditForm(previous => ({ ...previous, [field.key]: nextValue }))
                    },
                  }
                  return (
                    <div key={field.key} className={field.key === 'alamat' || field.key === 'alamat_lengkap' ? 'edit-profile-wide' : undefined}>
                      {field.key === 'alamat' && <h4>Alamat</h4>}
                      <label htmlFor={id}>{field.label}</label>
                      {field.key === 'status_pajak' ? (
                        <select {...props} disabled={savingProfile || taxStatuses.length === 0}>
                          <option value="">{taxStatuses.length ? 'Pilih status pajak' : 'Daftar status pajak tidak tersedia'}</option>
                          {value && !taxStatuses.some(status => status.nama_status === value) && <option value={value}>{value}</option>}
                          {taxStatuses.map(({ nama_status, keterangan }) => (
                            <option key={nama_status} value={nama_status}>
                              {keterangan ? `${nama_status} — ${keterangan}` : nama_status}
                            </option>
                          ))}
                        </select>
                      ) : 'options' in field ? (
                        <select {...props}>
                          <option value="">Pilih {field.label.toLowerCase()}</option>
                          {value && !Object.hasOwn(field.options, value) && <option value={value}>{value}</option>}
                          {Object.entries(field.options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                      ) : field.type === 'textarea' ? (
                        <textarea {...props} rows={3} maxLength={255} />
                      ) : (
                        <input {...props} type={field.type} inputMode={field.key === 'kode_pos' ? 'numeric' : undefined} maxLength={255} required={'required' in field && (Boolean(profileData[field.key]) || editForm[field.key] !== undefined)} />
                      )}
                    </div>
                  )
                })}
              </form>
            ) : (
              <div className="edit-profile-review">
              <p>Data berikut dikelola oleh HR.</p>
              {employeeProfileGroups.map(({ title, fields }) => (
                <details key={title} open={title === 'Data Kepegawaian'}>
                  <summary>{title}</summary>
                  <dl>
                  {fields.map(([key, label]) => (
                    <div key={key}>
                      <dt>{label}</dt>
                      <dd>{profileData[key] || '—'}</dd>
                    </div>
                  ))}
                  </dl>
                </details>
              ))}
              </div>
            )}
          </div>
          {profileSection === 'personal' && (
            <footer className="edit-profile-footer">
              {profileSaveError && <p role="alert">{profileSaveError}</p>}
              <button type="submit" form="edit-profile-form" disabled={savingProfile}>
                {savingProfile ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </footer>
          )}
        </dialog>
      )}

      {/* Change Password Modal */}
      {activeModal === 'changePassword' && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--panel-bg)', border: '1px solid var(--glass-border)', borderRadius: '20px', padding: '28px 24px', width: '100%', maxWidth: '400px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }} className="fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Ganti Password</h3>
              <button onClick={() => { setActiveModal(null); setPwForm({ old_password: '', new_password: '', confirm_password: '' }) }} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}>
                <X size={22} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {(['old', 'new', 'confirm'] as const).map((field) => {
                const labels = { old: 'Password Lama', new: 'Password Baru', confirm: 'Konfirmasi Password Baru' }
                const keys = { old: 'old_password', new: 'new_password', confirm: 'confirm_password' } as const
                return (
                  <div key={field}>
                    <label style={labelStyle}>{labels[field]}</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        style={{ ...inputStyle, paddingRight: '44px' }}
                        type={showPw[field] ? 'text' : 'password'}
                        value={pwForm[keys[field]]}
                        onChange={e => setPwForm(p => ({ ...p, [keys[field]]: e.target.value }))}
                        placeholder={`Masukkan ${labels[field].toLowerCase()}`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw(p => ({ ...p, [field]: !p[field] }))}
                        style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '2px' }}
                      >
                        {showPw[field] ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>
                )
              })}
              <button
                onClick={handleSavePassword}
                disabled={savingPw}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '13px', background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 700, fontSize: '0.95rem', cursor: savingPw ? 'not-allowed' : 'pointer', opacity: savingPw ? 0.7 : 1, marginTop: '4px' }}
              >
                {savingPw ? <Loader2 size={18} className="animate-spin" /> : <Key size={18} />}
                {savingPw ? 'Menyimpan...' : 'Perbarui Password'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="profile-header glass-panel">
        <button
          ref={settingsButtonRef}
          type="button"
          className="profile-settings-toggle"
          onClick={() => setActiveModal('settings')}
          aria-label={t.accountSettings}
          title={t.accountSettings}
          aria-haspopup="dialog"
        >
          <Settings size={22} />
        </button>
        <div className="profile-avatar-container">
          <div className="profile-avatar-wrapper" onClick={handleAvatarClick} style={{ position: 'relative' }}>
            <div className="profile-avatar-large">
              {profileData?.avatar_url ? (
                <img src={profileData.avatar_url} alt="Profile" className="profile-avatar-img" />
              ) : (
                initials
              )}
            </div>
            {uploading && (
              <div className="avatar-loading-overlay">
                <Loader2 size={24} className="animate-spin" />
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px', position: 'absolute', bottom: '0', right: '-10px' }}>
            <button 
              onClick={handleAvatarActionClick} 
              style={{ width: '36px', height: '36px', borderRadius: '50%', background: isProfileLocked() ? '#ef4444' : 'var(--accent-color)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}
            >
              {isProfileLocked() ? <Lock size={16} /> : <Camera size={16} />}
            </button>
            {isAvatarMenuOpen && (
              <div className="fade-in" style={{ position: 'absolute', top: '100%', right: 0, marginTop: '8px', background: 'var(--panel-bg)', borderRadius: '12px', padding: '6px', boxShadow: '0 10px 30px rgba(0,0,0,0.3)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', zIndex: 100, minWidth: '150px' }}>
                <button 
                  onClick={(e) => { setIsAvatarMenuOpen(false); triggerUpload(e); }} 
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                >
                  <Camera size={16} /> Ganti Foto
                </button>
                <button 
                  onClick={(e) => { setIsAvatarMenuOpen(false); handleDeleteAvatar(e); }} 
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', borderRadius: '8px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 500 }}
                >
                  <Trash2 size={16} /> Hapus Foto
                </button>
              </div>
            )}
          </div>
        </div>
        <input 
          type="file" 
          accept="image/*" 
          ref={fileInputRef} 
          style={{ display: 'none' }} 
          onChange={handleFileChange} 
        />
        <h2>{name}</h2>
        <p className="profile-role">{role}</p>
      </div>

      <div className="profile-section glass-panel">
        <h3 className="section-title">{t.personalInfo}</h3>
        
        <div className="info-list">
          <div className="info-item">
            <div className="info-icon"><Briefcase size={20} /></div>
            <div className="info-content">
              <span className="info-label">{t.employeeId}</span>
              <span className="info-value">{profileData?.nik || '-'}</span>
            </div>
          </div>
          
          <div className="info-item">
            <div className="info-icon"><Mail size={20} /></div>
            <div className="info-content">
              <span className="info-label">{t.email}</span>
              <span className="info-value">{profileData?.email || '-'}</span>
            </div>
          </div>
          
          <div className="info-item">
            <div className="info-icon"><Phone size={20} /></div>
            <div className="info-content">
              <span className="info-label">{t.phone}</span>
              <span className="info-value">{profileData?.no_hp || '-'}</span>
            </div>
          </div>

          <div className="info-item">
            <div className="info-icon"><MapPin size={20} /></div>
            <div className="info-content">
              <span className="info-label">{t.branchAddress}</span>
              <span className="info-value">{profileData?.cabang || '-'}</span>
            </div>
          </div>
        </div>
      </div>

      {isDriver(profileData?.pekerjaan) && (
        <section className="profile-section glass-panel" aria-labelledby="profile-vehicles-title">
          <h3 className="section-title" id="profile-vehicles-title">Kendaraan yang digunakan</h3>
          {profileData?.kendaraan_error ? (
            <p role="alert" style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Data kendaraan gagal dimuat. Silakan muat ulang halaman.</p>
          ) : profileData?.kendaraan?.length ? (
            <div className="info-list">
              {profileData.kendaraan.map(vehicle => (
                <div className="info-item" key={vehicle.id}>
                  <div className="info-icon"><Truck size={22} aria-hidden="true" /></div>
                  <div className="info-content">
                    <span className="info-label">Nomor polisi</span>
                    <span className="info-value">{vehicle.nomor_polisi || 'Belum tersedia'}</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '6px', lineHeight: 1.7 }}>
                      Kode: {vehicle.kode_no || '-'}<br />
                      Merek / jenis: {[vehicle.merek, vehicle.jenis].filter(Boolean).join(' / ') || '-'}
                      {vehicle.nickname && <><br />Nama kendaraan: {vehicle.nickname}</>}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.7 }}>Belum ada kendaraan yang terhubung dengan supir ini. Hubungi admin untuk memperbarui data kendaraan.</p>
          )}
        </section>
      )}

      {(activeModal === 'settings' || activeModal === 'location') && createPortal(
      <dialog
        ref={settingsDialogRef}
        className="profile-settings-dialog"
        aria-labelledby="profile-settings-title"
        onCancel={() => setActiveModal(null)}
        onClose={() => settingsButtonRef.current?.focus()}
        onClick={event => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect()
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setActiveModal(null)
          }
        }}
      >
        <div className="profile-settings-heading">
          {activeModal === 'location' && (
            <button type="button" className="profile-settings-action" onClick={() => setActiveModal('settings')} aria-label="Kembali ke pengaturan"><ArrowLeft size={20} /></button>
          )}
          <h3 id="profile-settings-title">{activeModal === 'location' ? 'Lokasi Terhubung' : t.accountSettings}</h3>
          <button type="button" className="profile-settings-action" onClick={() => setActiveModal(null)} aria-label="Tutup pengaturan"><X size={22} /></button>
        </div>
        {activeModal === 'location' ? <LocationStatus variant="banner" /> : (
        <div className="settings-list">
          <button className="setting-btn" onClick={openEditProfile} disabled={!profileData?.nik}>
            <div className="setting-btn-left">
              <div className="setting-icon-box blue">
                <User size={20} />
              </div>
              <div className="setting-btn-content">
                <span className="setting-btn-title">{t.editProfile}</span>
                <span className="setting-btn-desc">{t.editProfileDesc}</span>
              </div>
            </div>
            <div className="setting-arrow">
              <ChevronRight size={18} />
            </div>
          </button>
          
          <button 
            className="setting-btn" 
            onClick={() => {
              if (profileData?.is_face_verified) {
                setActiveModal('faceDetail')
              } else {
                openFaceRegistration()
              }
            }}
          >
            <div className="setting-btn-left">
              <div className="setting-icon-box emerald">
                <Scan size={20} />
              </div>
              <div className="setting-btn-content">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="setting-btn-title">{t.reverifyFace}</span>
                  {profileData?.is_face_verified ? (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '10px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10b981',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      letterSpacing: '0.2px'
                    }}>
                      <CheckCircle2 size={11} strokeWidth={2.5} /> Terdaftar
                    </span>
                  ) : (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '10px',
                      background: 'rgba(245, 158, 11, 0.15)',
                      color: '#f59e0b',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      letterSpacing: '0.2px'
                    }}>
                      Belum Terdaftar
                    </span>
                  )}
                </div>
                <span className="setting-btn-desc">
                  {profileData?.is_face_verified 
                    ? 'Wajah aktif untuk presensi · Ketuk untuk melihat detail' 
                    : t.reverifyFaceDesc}
                </span>
              </div>
            </div>
            <div className="setting-arrow">
              <ChevronRight size={18} />
            </div>
          </button>

          <button className="setting-btn" onClick={() => setActiveModal('changePassword')}>
            <div className="setting-btn-left">
              <div className="setting-icon-box amber">
                <Key size={20} />
              </div>
              <div className="setting-btn-content">
                <span className="setting-btn-title">{t.changePassword}</span>
                <span className="setting-btn-desc">{t.changePasswordDesc}</span>
              </div>
            </div>
            <div className="setting-arrow">
              <ChevronRight size={18} />
            </div>
          </button>
          <button type="button" className="setting-btn" onClick={() => setActiveModal('location')}>
            <div className="setting-btn-left">
              <div className="setting-icon-box emerald"><MapPin size={20} /></div>
              <div className="setting-btn-content">
                <span className="setting-btn-title">Lokasi Terhubung</span>
                <span className="setting-btn-desc">Periksa koneksi GPS dan izin lokasi perangkat</span>
              </div>
            </div>
            <div className="setting-arrow"><ChevronRight size={18} /></div>
          </button>
        </div>
        )}
      </dialog>, document.body)}

      {/* Reminder Settings Section */}
      {canUseReminders && <div className="profile-section glass-panel">
        <h3 className="section-title">Pengingat Absen</h3>
        <div className="settings-list">
          <button className="setting-btn" onClick={() => setActiveModal('reminder')}>
            <div className="setting-btn-left">
              <div className="setting-icon-box violet">
                <Bell size={20} />
              </div>
              <div className="setting-btn-content">
                <span className="setting-btn-title">Atur Pengingat Absen</span>
                <span className="setting-btn-desc">
                  {reminder.masukEnabled || reminder.pulangEnabled
                    ? `Aktif: ${reminder.masukEnabled ? `Masuk ${reminder.masukTime}` : ''}${reminder.masukEnabled && reminder.pulangEnabled ? ' · ' : ''}${reminder.pulangEnabled ? `Pulang ${reminder.pulangTime}` : ''}`
                    : 'Belum ada pengingat diaktifkan'}
                </span>
              </div>
            </div>
            <div className="setting-arrow">
              <ChevronRight size={18} />
            </div>
          </button>
        </div>
      </div>}

      {/* Reminder Modal */}
      {canUseReminders && activeModal === 'reminder' && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--panel-bg)', border: '1px solid var(--glass-border)', borderRadius: '20px', padding: '28px 24px', width: '100%', maxWidth: '400px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }} className="fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlarmClock size={22} style={{ color: '#a78bfa' }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Pengingat Absen</h3>
              </div>
              <button onClick={() => setActiveModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}>
                <X size={22} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Absen Masuk */}
              <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: reminder.masukEnabled ? '14px' : '0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
                      <Clock size={17} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Absen Masuk</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Notifikasi sebelum jam kerja</div>
                    </div>
                  </div>
                  {/* Toggle */}
                  <button
                    onClick={async () => {
                      if (!reminder.masukEnabled) { if (!await requestNotifPermission()) return }
                      saveReminder({ ...reminder, masukEnabled: !reminder.masukEnabled })
                    }}
                    style={{
                      width: '48px', height: '26px', borderRadius: '13px', border: 'none', cursor: 'pointer',
                      background: reminder.masukEnabled ? '#3b82f6' : 'rgba(255,255,255,0.12)',
                      position: 'relative', transition: 'background 0.25s ease', flexShrink: 0
                    }}
                  >
                    <span style={{
                      position: 'absolute', top: '3px',
                      left: reminder.masukEnabled ? '25px' : '3px',
                      width: '20px', height: '20px', borderRadius: '50%',
                      background: '#fff', transition: 'left 0.25s ease',
                      boxShadow: '0 1px 4px rgba(0,0,0,0.3)'
                    }} />
                  </button>
                </div>
                {reminder.masukEnabled && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Jam:</label>
                    <input
                      type="time"
                      value={reminder.masukTime}
                      onChange={e => saveReminder({ ...reminder, masukTime: e.target.value })}
                      style={{ flex: 1, padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-primary)', fontSize: '1rem', outline: 'none' }}
                    />
                  </div>
                )}
              </div>

              {/* Absen Pulang */}
              <div style={{ background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: '14px', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: reminder.pulangEnabled ? '14px' : '0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                      <Clock size={17} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Absen Pulang</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Notifikasi akhir jam kerja</div>
                    </div>
                  </div>
                  {/* Toggle */}
                  <button
                    onClick={async () => {
                      if (!reminder.pulangEnabled) { if (!await requestNotifPermission()) return }
                      saveReminder({ ...reminder, pulangEnabled: !reminder.pulangEnabled })
                    }}
                    style={{
                      width: '48px', height: '26px', borderRadius: '13px', border: 'none', cursor: 'pointer',
                      background: reminder.pulangEnabled ? '#10b981' : 'rgba(255,255,255,0.12)',
                      position: 'relative', transition: 'background 0.25s ease', flexShrink: 0
                    }}
                  >
                    <span style={{
                      position: 'absolute', top: '3px',
                      left: reminder.pulangEnabled ? '25px' : '3px',
                      width: '20px', height: '20px', borderRadius: '50%',
                      background: '#fff', transition: 'left 0.25s ease',
                      boxShadow: '0 1px 4px rgba(0,0,0,0.3)'
                    }} />
                  </button>
                </div>
                {reminder.pulangEnabled && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Jam:</label>
                    <input
                      type="time"
                      value={reminder.pulangTime}
                      onChange={e => saveReminder({ ...reminder, pulangTime: e.target.value })}
                      style={{ flex: 1, padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--glass-border)', background: 'var(--bg-color)', color: 'var(--text-primary)', fontSize: '1rem', outline: 'none' }}
                    />
                  </div>
                )}
              </div>

              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)', textAlign: 'center', lineHeight: 1.5 }}>
                ⚠️ Pengingat hanya berfungsi saat aplikasi terbuka di browser.
              </p>

              <button
                onClick={() => setActiveModal(null)}
                style={{ padding: '13px', background: 'linear-gradient(135deg, #a78bfa, #7c3aed)', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer' }}
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Face Biometric Status & Re-verification Modal */}
      {activeModal === 'faceDetail' && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.78)', backdropFilter: 'blur(8px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div style={{ background: 'var(--panel-bg)', border: '1px solid var(--glass-border)', borderRadius: '24px', padding: '26px 22px', width: '100%', maxWidth: '420px', boxShadow: '0 25px 60px rgba(0,0,0,0.6)', maxHeight: '90vh', overflowY: 'auto' }} className="fade-in">
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>Biometrik Wajah</h3>
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Status data wajah terdaftar Anda</p>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px', borderRadius: '8px' }}>
                <X size={22} />
              </button>
            </div>

            {/* Photo Preview with Futuristic Biometric Frame */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '14px 0 22px' }}>
              <div style={{
                position: 'relative',
                width: '180px',
                height: '210px',
                borderRadius: '20px',
                padding: '4px',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.6), rgba(56, 189, 248, 0.3), rgba(16, 185, 129, 0.1))',
                boxShadow: '0 0 35px rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {/* Image */}
                <div style={{ width: '100%', height: '100%', borderRadius: '16px', overflow: 'hidden', background: '#0b132b', position: 'relative' }}>
                  {profileData?.face_verification_url || profileData?.avatar_url ? (
                    <img 
                      src={profileData?.face_verification_url || profileData?.avatar_url} 
                      alt="Wajah Terdaftar" 
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                      <Scan size={56} />
                    </div>
                  )}
                  {/* Subtle Scan Overlay Line */}
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '2px',
                    background: 'linear-gradient(90deg, transparent, #10b981, transparent)',
                    boxShadow: '0 0 10px #10b981',
                    animation: 'scanLine 3s infinite linear'
                  }} />
                </div>

                {/* Floating Badge */}
                <div style={{
                  position: 'absolute',
                  bottom: '-12px',
                  background: 'rgba(15, 23, 42, 0.95)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  color: '#10b981',
                  borderRadius: '20px',
                  padding: '5px 14px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                  letterSpacing: '0.3px',
                  whiteSpace: 'nowrap'
                }}>
                  <CheckCircle2 size={13} color="#10b981" />
                  <span>TERVERIFIKASI AKTIF</span>
                </div>
              </div>
            </div>

            {/* Info Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '22px' }}>
              <div style={{
                background: 'var(--glass-bg)',
                border: '1px solid var(--glass-border)',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Status Biometrik</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
                  Aktif & Terlindungi
                </span>
              </div>

              <div style={{
                background: 'var(--glass-bg)',
                border: '1px solid var(--glass-border)',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Waktu Verifikasi</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {profileData?.face_verified_at 
                    ? new Date(profileData.face_verified_at).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }).replace(/\./g, ':') + ' WIB'
                    : 'Sudah Terdaftar'}
                </span>
              </div>

              <div style={{
                background: 'var(--glass-bg)',
                border: '1px solid var(--glass-border)',
                borderRadius: '14px',
                padding: '12px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Standar Biometrik</span>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#38bdf8' }}>
                  Threshold Toleran (0,50)
                </span>
              </div>
            </div>

            {/* Note box */}
            <div style={{
              marginTop: '14px',
              padding: '12px',
              borderRadius: '12px',
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.2)',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)',
              lineHeight: '1.45'
            }}>
              💡 Foto wajah ini digunakan sistem untuk mencocokkan wajah Anda secara otomatis saat Presensi Masuk & Pulang. Jika foto lama buram atau ada perubahan penampilan, Anda dapat memindai ulang.
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
              {profileData?.feature_permissions?.['perbarui_wajah'] === true ? (
                <button
                  onClick={() => {
                    setActiveModal(null);
                    openFaceRegistration();
                  }}
                  style={{
                    width: '100%',
                    padding: '13px',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: 'white',
                    border: 'none',
                    borderRadius: '14px',
                    fontWeight: 700,
                    fontSize: '0.92rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 16px rgba(16, 185, 129, 0.35)',
                    transition: 'all 0.2s'
                  }}
                >
                  <RefreshCw size={17} />
                  Pindai / Perbarui Wajah Ulang
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '13px',
                      background: 'rgba(255, 255, 255, 0.04)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '14px',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      cursor: 'not-allowed',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      opacity: 0.7
                    }}
                  >
                    <Lock size={16} />
                    Pindai Ulang Wajah Terkunci
                  </button>
                  <span style={{ fontSize: '0.74rem', color: '#f59e0b', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                    🔒 Hubungi tim IT untuk membuka hak akses fitur pembaruan wajah.
                  </span>
                </div>
              )}

              <button
                onClick={() => setActiveModal(null)}
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'transparent',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)',
                  borderRadius: '14px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: 'pointer'
                }}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

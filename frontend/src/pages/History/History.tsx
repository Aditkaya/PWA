import { useState, useEffect } from 'react'
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Info, Loader2, MapPin, ChevronDown, ChevronUp, X, FileText, Trash2, AlertTriangle, Clock, Search, UserCheck } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import { useLangStore } from '../../store/lang.store'
import { translations } from '../../utils/translations'
import { getOfflineAttendances } from '../../utils/offlineQueue'
import './History.css'

interface HistoryItem {
  id: number | string
  date: string
  type: string
  time: string
  status: string
  foto?: string | null
  location?: string | null
  lat?: number | null
  lng?: number | null
  keterangan?: string | null
  is_overnight?: boolean
}

interface PermohonanItem {
  id: number
  tipe: string
  jenis: string
  tanggal_mulai: string
  tanggal_selesai: string
  waktu?: string
  keterangan: string
  status: string
  created_at: string
  approved_by_name?: string
  keterangan_rencana?: string
  keterangan_karyawan?: string
}

interface HolidayItem {
  tanggal: string
  keterangan: string
}

export default function History() {
  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState<'absensi' | 'permohonan'>('absensi')
  const [historyData, setHistoryData] = useState<HistoryItem[]>([])
  const [permohonanData, setPermohonanData] = useState<PermohonanItem[]>([])
  const [holidaysData, setHolidaysData] = useState<HolidayItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPermohonanFilter, setSelectedPermohonanFilter] = useState('')

  const { lang } = useLangStore()
  const t = translations[lang]

  const [currentDate, setCurrentDate] = useState(new Date()) // Set to current date
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null)
  const [expandedItems, setExpandedItems] = useState<(number | string)[]>([])
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; tipe: string } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [editingKeterangan, setEditingKeterangan] = useState<number | null>(null)
  const [keteranganInput, setKeteranganInput] = useState('')
  const [savingKeterangan, setSavingKeterangan] = useState(false)

  const fetchData = async (showLoading = false) => {
    if (!user?.id) return
    try {
      if (showLoading) setLoading(true)
      const month = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`
      const [histRes, permRes, holiRes] = await Promise.all([
        fetch(`/api/history?user_id=${user.id}&month=${month}`).catch(() => null),
        fetch(`/api/permohonan?user_id=${user.id}`).catch(() => null),
        fetch('/api/holidays').catch(() => null)
      ])

      if (histRes?.ok) {
        const histResult = await histRes.json()
        setHistoryData(histResult.data)
      }
      
      if (permRes?.ok) {
        const permResult = await permRes.json()
        setPermohonanData(permResult.data)
      }

      if (holiRes?.ok) {
        const holiResult = await holiRes.json()
        setHolidaysData(holiResult.data || [])
      }

      // Gabungkan antrean offline yang belum tersinkronisasi
      try {
        const offlineItems = await getOfflineAttendances();
        if (offlineItems.length > 0 && user?.id) {
          const offlineHistoryItems: HistoryItem[] = offlineItems
            .filter(item => item.user_id === user.id)
            .map(item => {
              const timePart = item.waktu_offline.split(' ')[1] || '';
              const datePart = item.waktu_offline.split(' ')[0] || '';
              return {
                id: item.id,
                date: datePart,
                actual_date: datePart,
                type: item.tipe,
                time: timePart.slice(0, 5),
                status: item.status === 'failed' ? 'Sinkronisasi Gagal' : 'Menunggu Sinkronisasi',
                foto: item.foto_base64,
                location: item.detail_lokasi || 'Offline',
                keterangan: (item.keterangan ? item.keterangan + ' ' : '') + (item.error_message ? `[Gagal: ${item.error_message}]` : '[Menunggu Sinkronisasi Server]')
              };
            });
          setHistoryData(prev => {
            const existingIds = new Set(prev.map(h => String(h.id)));
            const toAdd = offlineHistoryItems.filter(item => !existingIds.has(String(item.id)));
            return [...toAdd, ...prev];
          });
        }
      } catch (e) {
        console.warn('Gagal membaca antrean offline di History:', e);
      }
    } catch (error) {
      console.error("Failed to fetch history data", error)
    } finally {
      if (showLoading) setLoading(false)
    }
  }

  useEffect(() => {
    fetchData(true)
  }, [user, currentDate])

  const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()
  const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1).getDay()
  const monthNames = t.months

  // Generate blank spaces for the first week
  const blanks = Array.from({ length: firstDayOfMonth }, (_, i) => i)
  
  // Generate days of the month
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1)

  const handlePrevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))
    setSelectedDay(null)
  }
  const handleNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))
    setSelectedDay(null)
  }

  const getIndicatorsForDay = (day: number) => {
    const formattedMonth = String(currentDate.getMonth() + 1).padStart(2, '0')
    const formattedDay = String(day).padStart(2, '0')
    const dateString = `${currentDate.getFullYear()}-${formattedMonth}-${formattedDay}`
    
    const dayEvents = historyData.filter(event => event.date === dateString)
    const dayPermohonan = permohonanData.filter(p => {
      const isApproved = p.status.toLowerCase() === 'disetujui' || p.status.toLowerCase() === 'approved';
      if (p.tipe === 'Cuti' && new Date(`${dateString}T00:00:00Z`).getUTCDay() === 0) return false;
      return p.tanggal_mulai <= dateString && p.tanggal_selesai >= dateString && isApproved;
    })
    
    const dots: { id: string | number, class: string, title: string }[] = []
    
    let hasCheckin = false;
    let hasCheckout = false;
    let hasPermit = false;
    
    dayEvents.forEach(ev => {
      let dotClass = null
      let dotTitle = null
      if (ev.type.toLowerCase().includes('in') || ev.type.toLowerCase().includes('masuk')) {
        if (!hasCheckin) {
          dotClass = 'dot-checkin'
          dotTitle = `Masuk - ${ev.time}`
          hasCheckin = true
        }
      } else if (ev.type.toLowerCase().includes('out') || ev.type.toLowerCase().includes('pulang')) {
        if (!hasCheckout) {
          dotClass = 'dot-checkout'
          dotTitle = `Pulang - ${ev.time}`
          hasCheckout = true
        }
      } else if (ev.type.toLowerCase().includes('izin')) {
        if (!hasPermit) {
          dotClass = 'dot-permit'
          dotTitle = `Izin - ${ev.time}`
          hasPermit = true
        }
      }
      
      if (dotClass && dotTitle) {
        dots.push({ id: `ev-${ev.id}`, class: dotClass, title: dotTitle })
      }
    })

    dayPermohonan.forEach(p => {
      if (p.tipe === 'Izin' && p.jenis.toLowerCase().includes('sakit')) {
        dots.push({ id: `p-${p.id}`, class: 'dot-sick', title: 'Sakit' })
      } else if (p.tipe === 'Cuti') {
        dots.push({ id: `p-${p.id}`, class: 'dot-leave', title: 'Cuti' })
      } else if (p.tipe === 'Izin' && !p.jenis.toLowerCase().includes('sakit')) {
        dots.push({ id: `p-${p.id}`, class: 'dot-permit', title: 'Izin' })
      }
    })

    return dots
  }

  // Get events for a specific day
  const getEventsForDay = (day: number) => {
    const formattedMonth = String(currentDate.getMonth() + 1).padStart(2, '0')
    const formattedDay = String(day).padStart(2, '0')
    const dateString = `${currentDate.getFullYear()}-${formattedMonth}-${formattedDay}`
    
    return historyData.filter(event => event.date === dateString)
  }

  const selectedEvents = selectedDay ? getEventsForDay(selectedDay) : []
  
  const getPermohonanFilterKey = (item: PermohonanItem) =>
    `${(item.tipe || '').trim().toLocaleLowerCase()}::${(item.jenis || '').trim().toLocaleLowerCase()}`
  const permohonanFilterOptions = permohonanData.reduce<Array<{ value: string; label: string }>>((options, item) => {
    const value = getPermohonanFilterKey(item)
    if (!options.some(option => option.value === value)) {
      options.push({ value, label: item.jenis ? `${item.tipe} - ${item.jenis}` : item.tipe })
    }
    return options
  }, [])
  const filteredPermohonanData = selectedPermohonanFilter
    ? permohonanData.filter(item => {
        if (getPermohonanFilterKey(item) !== selectedPermohonanFilter) return false
        if (!searchQuery) return true
        const query = searchQuery.toLowerCase()
        return (
          (item.tipe || '').toLowerCase().includes(query) ||
          (item.jenis || '').toLowerCase().includes(query) ||
          (item.keterangan || '').toLowerCase().includes(query) ||
          (item.status || '').toLowerCase().includes(query)
        )
      })
    : []
  
  const toggleItem = async (id: number | string) => {
    const isExpanding = !expandedItems.includes(id);
    if (isExpanding) {
      // Background refresh to get the latest data or remove if deleted
      await fetchData(false);
    }
    setExpandedItems(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id])
  }

  const handleDeletePermohonan = async () => {
    if (!deleteConfirm || !user?.id) return
    setDeleting(true)
    try {
      const res = await fetch('/api/permohonan', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: deleteConfirm.id, tipe: deleteConfirm.tipe, user_id: user.id })
      })
      if (res.ok) {
        setDeleteConfirm(null)
        await fetchData(false)
      }
    } catch (e) {
      console.error('Gagal menghapus permohonan', e)
    } finally {
      setDeleting(false)
    }
  }

  const handleSaveKeterangan = async (id: number) => {
    if (!user?.id) return
    setSavingKeterangan(true)
    try {
      const res = await fetch('/api/permohonan/keterangan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, user_id: user.id, keterangan: keteranganInput })
      })
      if (res.ok) {
        setEditingKeterangan(null)
        await fetchData(false)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setSavingKeterangan(false)
    }
  }

  if (loading) {
    return (
      <div className="history-page fade-in history-loading">
        <Loader2 size={32} className="animate-spin" />
      </div>
    )
  }

  return (
    <div className="history-page fade-in">
      <div className="tab-switcher glass-panel">
        <button 
          onClick={() => setActiveTab('absensi')}
          className={`tab-btn ${activeTab === 'absensi' ? 'active' : 'inactive'}`}
        >
          {t.absensi}
        </button>
        <button 
          onClick={() => setActiveTab('permohonan')}
          className={`tab-btn ${activeTab === 'permohonan' ? 'active' : 'inactive'}`}
        >
          {t.permohonan}
        </button>
      </div>

      {activeTab === 'absensi' ? (
        <>
          <div className="calendar-header glass-panel">
            <button className="icon-btn" onClick={handlePrevMonth}><ChevronLeft size={24} /></button>
            <div className="month-title">
              <CalendarIcon size={20} />
              <h2>{monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}</h2>
            </div>
            <button className="icon-btn" onClick={handleNextMonth}><ChevronRight size={24} /></button>
          </div>

          <div className="calendar-container glass-panel">
            <div className="calendar-days-header">
              {t.daysShort.map((day: string, idx: number) => <span key={idx}>{day}</span>)}
            </div>
            <div className="calendar-grid">
              {blanks.map((_, idx) => (
                <div key={`blank-${idx}`} className="calendar-cell empty"></div>
              ))}
              {days.map((day) => {
                const realToday = new Date()
                const isToday = day === realToday.getDate() && currentDate.getMonth() === realToday.getMonth() && currentDate.getFullYear() === realToday.getFullYear()
                const isSelected = selectedDay === day
                
                const formattedMonth = String(currentDate.getMonth() + 1).padStart(2, '0')
                const formattedDay = String(day).padStart(2, '0')
                const dateString = `${currentDate.getFullYear()}-${formattedMonth}-${formattedDay}`
                const holiday = holidaysData.find(h => h.tanggal === dateString)
                
                return (
                  <div 
                    key={day} 
                    className={`calendar-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${holiday ? 'holiday' : ''}`}
                    onClick={() => setSelectedDay(day)}
                  >
                    <span className="day-number">{day}</span>
                    <div className="event-dots">
                      {getIndicatorsForDay(day).map(dot => (
                        <span key={dot.id} className={`event-dot ${dot.class}`} title={dot.title}></span>
                      ))}
                    </div>
                    {holiday && <span className="holiday-desc">{holiday.keterangan}</span>}
                  </div>
                )
              })}
              </div>
            </div>

            <div className="calendar-legend glass-panel">
              <div className="legend-item"><span className="event-dot dot-checkin"></span> Masuk</div>
              <div className="legend-item"><span className="event-dot dot-checkout"></span> Pulang</div>
              <div className="legend-item"><span className="event-dot dot-sick"></span> Sakit</div>
              <div className="legend-item"><span className="event-dot dot-leave"></span> Cuti</div>
              <div className="legend-item"><span className="event-dot dot-permit"></span> Izin</div>
            </div>

            {selectedDay && (
            <div className="selected-date-details fade-in">
              <h3 className="detail-title">
                {t.detail}: {selectedDay} {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
              </h3>
              
              {selectedEvents.length > 0 ? (
                <div className="history-list">
                  {selectedEvents.map((item) => (
                    <div key={item.id} className="history-card glass-panel">
                      <div 
                        className={`history-card-header ${expandedItems.includes(item.id) ? 'expanded' : 'collapsed'}`} 
                        onClick={() => toggleItem(item.id)}
                      >
                        <div className="history-card-header-title">
                          <span className={`badge ${item.type.replace(/\s+/g, '-').toLowerCase()}`}>
                            {item.type}
                          </span>
                          <span className="time">
                            {item.time}
                            {item.is_overnight && (
                              <span className="overnight-badge" title="Absensi ini terjadi di hari berikutnya namun dikaitkan ke hari kerja ini">+1 hari</span>
                            )}
                          </span>
                        </div>
                        <div className="history-card-header-status">
                          {item.status?.toLowerCase() !== 'persetujuan' && (
                            <span className={`status-text ${
                              item.status === 'Tepat Waktu' || item.status === 'Disetujui' || item.status === 'Selesai'
                                ? 'status-ok'
                                : item.status === 'Ditolak'
                                  ? 'status-rejected'
                                  : 'status-warn'
                            }`}>
                              {item.status === 'Ditolak' ? '✗ Ditolak' : item.status}
                            </span>
                          )}
                          {expandedItems.includes(item.id) ? <ChevronUp size={20} color="var(--text-secondary)" /> : <ChevronDown size={20} color="var(--text-secondary)" />}
                        </div>
                      </div>
                      
                      {expandedItems.includes(item.id) && (
                        <div className="history-card-body">
                          <div className="history-details">
                            {item.status?.toLowerCase() !== 'persetujuan' && (
                              <div className="detail-item">
                                <Info size={16} />
                                <span>{t.status}: {item.status}</span>
                              </div>
                            )}
                            {item.keterangan && (
                              <div className="detail-item detail-item-full">
                                <FileText size={16} className="detail-item-icon" />
                                <span className="detail-item-text">
                                  <strong>{t.descReason}:</strong> {item.keterangan}
                                </span>
                              </div>
                            )}
                            <div className="detail-item detail-item-full">
                              <MapPin size={16} className="detail-item-icon" />
                              <span className="detail-item-text">
                                {item.location ? (
                                  <>
                                    {item.location}
                                    <br />
                                    <span className="detail-location-coords">
                                      Lat: {item.lat} | Lng: {item.lng}
                                    </span>
                                  </>
                                ) : t.noLocation}
                              </span>
                            </div>
                          </div>
                          {item.foto && (
                            <div className="history-photo">
                              <img 
                                src={item.foto.startsWith('/') ? item.foto : `/${item.foto}`} 
                                alt="Foto Absensi" 
                                onClick={() => setEnlargedPhoto(item.foto!)}
                                className="history-photo-img"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state glass-panel">
                  <Info size={32} />
                  <p>{t.noHistory}</p>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="permohonan-list fade-in">
          <div className="permohonan-filter-container glass-panel">
            <label htmlFor="permohonan-category-filter">Filter jenis permohonan</label>
            <select
              id="permohonan-category-filter"
              value={selectedPermohonanFilter}
              onChange={(event) => {
                setSelectedPermohonanFilter(event.target.value)
                setSearchQuery('')
              }}
            >
              <option value="">Pilih jenis permohonan</option>
              {permohonanFilterOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="search-container glass-panel" style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', padding: '10px 16px', gap: '8px', borderRadius: '12px' }}>
            <Search size={20} color="var(--text-secondary)" />
            <input 
              type="text" 
              placeholder="Cari dalam kategori terpilih..."
              value={searchQuery}
              disabled={!selectedPermohonanFilter}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ flex: 1, background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', fontSize: '0.95rem', opacity: selectedPermohonanFilter ? 1 : 0.5 }}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="icon-btn" style={{ padding: '4px' }}>
                <X size={16} />
              </button>
            )}
          </div>

          {!selectedPermohonanFilter ? (
            <div className="empty-state glass-panel">
              <Info size={32} />
              <p>Pilih jenis permohonan untuk menampilkan data.</p>
            </div>
          ) : filteredPermohonanData.length > 0 ? (
            <div className="history-list">
              {filteredPermohonanData.map(item => {
                const itemKey = `${item.tipe}-${item.id}`;
                const isExpanded = expandedItems.includes(itemKey);
                return (
                <div key={itemKey} className="history-card glass-panel">
                  <div 
                    className={`history-card-header ${isExpanded ? 'expanded' : 'collapsed'}`}
                    onClick={() => toggleItem(itemKey)}
                  >
                    <div className="history-card-header-title">
                      <span className={`badge ${item.tipe === 'Cuti' ? 'badge-cuti' : 'badge-izin'}`}>
                        {item.tipe} - {item.jenis}
                      </span>
                    </div>
                    <div className="history-card-header-status">
                      <span className={`status-text ${item.status === 'Disetujui' ? 'status-ok' : item.status === 'Ditolak' ? 'status-err-custom' : 'status-warn'}`}>
                        {item.status}
                      </span>
                      {item.status.toLowerCase().includes('pending') && (
                        <button
                          onClick={(e) => { e.stopPropagation(); setDeleteConfirm({ id: item.id, tipe: item.tipe }); }}
                          title="Hapus permohonan"
                          className="btn-delete-permohonan"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                      {isExpanded ? <ChevronUp size={20} color="var(--text-secondary)" /> : <ChevronDown size={20} color="var(--text-secondary)" />}
                    </div>
                  </div>
                  {isExpanded && (
                  <div className="history-card-body">
                    <div className="permohonan-details-col">
                      <div className="permohonan-detail-item">
                        <div className="permohonan-detail-icon-wrap">
                           <CalendarIcon size={18} className="permohonan-detail-icon" />
                        </div>
                        <div className="permohonan-detail-text-wrap">
                          <span className="permohonan-detail-label">{t.date}</span>
                          <span className="permohonan-detail-value">
                            {item.tanggal_mulai} {item.tanggal_mulai !== item.tanggal_selesai && ` s/d ${item.tanggal_selesai}`}
                          </span>
                        </div>
                      </div>
                      {item.waktu && (
                        <div className="permohonan-detail-item">
                          <div className="permohonan-detail-icon-wrap">
                             <Clock size={18} className="permohonan-detail-icon" />
                          </div>
                          <div className="permohonan-detail-text-wrap">
                            <span className="permohonan-detail-label">WAKTU</span>
                            <span className="permohonan-detail-value">{item.waktu}</span>
                          </div>
                        </div>
                      )}
                      <div className="permohonan-detail-item">
                        <div className="permohonan-detail-icon-wrap">
                           <Info size={18} className="permohonan-detail-icon" />
                        </div>
                        <div className="permohonan-detail-text-wrap">
                          <span className="permohonan-detail-label">{t.descReason}</span>
                          <span className="permohonan-detail-value-light" style={{ display: 'flex', flexDirection: 'column' }}>
                            {item.tipe !== 'Lembur' && <span>{item.keterangan || '-'}</span>}
                            {item.tipe === 'Lembur' && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {item.keterangan_rencana && (
                                  <div>
                                    <strong style={{ fontSize: '0.85em', color: 'var(--text-secondary)' }}>Keterangan Rencana Lembur:</strong>
                                    <div style={{ marginTop: '4px' }}>{item.keterangan_rencana}</div>
                                  </div>
                                )}
                                <div style={{ paddingTop: item.keterangan_rencana ? '8px' : '0', borderTop: item.keterangan_rencana ? '1px solid rgba(255,255,255,0.1)' : 'none' }}>
                                  <strong style={{ fontSize: '0.85em', color: 'var(--text-secondary)' }}>Keterangan Karyawan:</strong>
                                  {editingKeterangan === item.id ? (
                                    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                      <textarea 
                                        value={keteranganInput}
                                        onChange={(e) => setKeteranganInput(e.target.value)}
                                        placeholder="Tuliskan alasan/keterangan aktual..."
                                        style={{ width: '100%', minHeight: '60px', padding: '8px', borderRadius: '8px', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: 'white', resize: 'vertical' }}
                                        onClick={(e) => e.stopPropagation()}
                                      />
                                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                        <button className="btn-cancel" style={{ padding: '4px 12px', fontSize: '0.85em' }} onClick={(e) => { e.stopPropagation(); setEditingKeterangan(null); }}>Batal</button>
                                        <button className="btn-confirm success" style={{ padding: '4px 12px', fontSize: '0.85em' }} onClick={(e) => { e.stopPropagation(); handleSaveKeterangan(item.id); }} disabled={savingKeterangan}>{savingKeterangan ? 'Menyimpan...' : 'Simpan'}</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div style={{ marginTop: '4px' }}>
                                      {item.keterangan_karyawan || <span style={{ fontStyle: 'italic', opacity: 0.5 }}>Belum ada keterangan</span>}
                                      {item.status.toLowerCase().includes('pending') && (
                                        <button 
                                          style={{ display: 'block', marginTop: '4px', background: 'none', border: 'none', color: 'var(--accent-color)', cursor: 'pointer', fontSize: '0.85em', padding: 0, textDecoration: 'underline' }}
                                          onClick={(e) => { e.stopPropagation(); setKeteranganInput(item.keterangan_karyawan || ''); setEditingKeterangan(item.id); }}
                                        >
                                          {item.keterangan_karyawan ? 'Edit Keterangan' : '+ Tambah Keterangan'}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="permohonan-detail-item">
                        <div className="permohonan-detail-icon-wrap">
                           <FileText size={18} className="permohonan-detail-icon" />
                        </div>
                        <div className="permohonan-detail-text-wrap">
                          <span className="permohonan-detail-label">DIAJUKAN PADA</span>
                          <span className="permohonan-detail-value-light">
                            {new Date(item.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/\./g, ':')}
                          </span>
                        </div>
                      </div>
                      {(item.status === 'Disetujui' || item.status === 'Ditolak') && item.approved_by_name && (
                        <div className="permohonan-detail-item">
                          <div className="permohonan-detail-icon-wrap">
                             <UserCheck size={18} className="permohonan-detail-icon" style={{ color: item.status === 'Disetujui' ? 'var(--success-color)' : 'var(--error-color)' }} />
                          </div>
                          <div className="permohonan-detail-text-wrap">
                            <span className="permohonan-detail-label">{item.status.toUpperCase()} OLEH</span>
                            <span className="permohonan-detail-value" style={{ fontWeight: 600 }}>{item.approved_by_name}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                </div>
              )})}
            </div>
          ) : (
            <div className="empty-state glass-panel">
              <Info size={32} />
              <p>{t.noPermitHistory}</p>
            </div>
          )}
        </div>
      )}

      {enlargedPhoto && (
        <div 
          className="modal-overlay" 
          onClick={() => setEnlargedPhoto(null)}
        >
          <div className="image-modal-content" onClick={(e) => e.stopPropagation()}>
            <img src={enlargedPhoto.startsWith('/') ? enlargedPhoto : `/${enlargedPhoto}`} className="image-modal-img" alt="Foto Diperbesar" />
            <button 
              onClick={() => setEnlargedPhoto(null)}
              className="image-modal-close"
            >
              <X size={32} />
            </button>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div
          onClick={() => setDeleteConfirm(null)}
          className="modal-overlay modal-overlay-light"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="confirm-modal-content"
          >
            <div className="confirm-modal-body">
              <div className="confirm-modal-icon-wrap">
                <AlertTriangle size={28} color="#ef4444" />
              </div>
              <div>
                <h3 className="confirm-modal-title">Hapus Permohonan?</h3>
                <p className="confirm-modal-text">
                  Permohonan <strong>{deleteConfirm.tipe}</strong> ini akan dihapus secara permanen dan tidak dapat dikembalikan.
                </p>
              </div>
              <div className="confirm-modal-actions">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  disabled={deleting}
                  className="btn-cancel"
                >
                  Batal
                </button>
                <button
                  onClick={handleDeletePermohonan}
                  disabled={deleting}
                  className={`btn-danger ${deleting ? 'disabled' : ''}`}
                >
                  {deleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                  {deleting ? 'Menghapus...' : 'Hapus'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { FileText, Search, MapPin, Truck, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Play, CheckCircle2, PackageOpen } from 'lucide-react'
import api from '../../services/axios'
import './surat-jalan.css'

interface Surat {
  id: number
  source: 'surat_jalans' | 'surat_jalan_bongkarans'
  no_surat_jalan: string | null
  tanggal_surat_jalan: string | null
  status: string | null
  status_surat_jalan: string | null
  kegiatan: string | null
  pengirim: string | null
  jenis_barang: string | null
  supir: string | null
  supir2: string | null
  no_plat: string | null
  tujuan_pengambilan: string | null
  tujuan_pengiriman: string | null
  alamat_penerima: string | null
  no_kontainer: string | null
  no_seal: string | null
  tipe_kontainer: string | null
  tanggal_muat: string | null
  tanggal_berangkat: string | null
  waktu_berangkat: string | null
  aktifitas: string | null
  started_at: string | null
  completed_at: string | null
  actions: { mulai: boolean; selesai: boolean }
  needs_checkpoint: boolean
}
const documentKey = (row: Surat) => `${row.source}:${row.id}`
function date(value: string | null) {
  if (!value) return '-'
  const parsed = new Date(value.slice(0, 10) + 'T00:00:00')
  return Number.isNaN(parsed.getTime()) ? '-' : parsed.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}
function timestamp(value: string) {
  const parsed = new Date(value.replace(' ', 'T') + '+07:00')
  return Number.isNaN(parsed.getTime()) ? '-' : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(parsed) + ' WIB'
}

export default function SuratJalan() {
  const [source, setSource] = useState<Surat['source']>('surat_jalans')
  const bongkaran = source === 'surat_jalan_bongkarans'
  const title = bongkaran ? 'Surat Jalan Bongkaran' : 'Surat Jalan'
  const [rows, setRows] = useState<Surat[]>([])
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState({ total: 0, page: 1, last_page: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [pending, setPending] = useState<string | null>(null)
  const actionLock = useRef(false)
  const [notice, setNotice] = useState<{ key: string; text: string; error: boolean } | null>(null)
  const changeSource = (next: Surat['source']) => {
    if (next === source || actionLock.current) return
    setSource(next)
    setSearch('')
    setQuery('')
    setPage(1)
    setRows([])
    setLoading(true)
    setNotice(null)
  }
  const updateProgress = async (row: Surat, action: 'mulai' | 'selesai') => {
    if (actionLock.current) return
    actionLock.current = true
    setPending(documentKey(row))
    setNotice(null)
    try {
      const { data } = await api.post(`/surat-jalan/${row.id}/progress`, { action, source: row.source })
      setRows(previous => previous.map(item => documentKey(item) === documentKey(row) ? { ...item, ...data.data } : item))
      setNotice({ key: documentKey(row), text: data.message, error: false })
      setRetry(value => value + 1)
    } catch (err: any) {
      setNotice({ key: documentKey(row), text: err.response?.data?.message || 'Gagal menyimpan progres. Periksa koneksi dan coba lagi.', error: true })
      if ([404, 409].includes(err.response?.status)) setRetry(value => value + 1)
    } finally {
      actionLock.current = false
      setPending(null)
    }
  }
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api.get('/surat-jalan', { params: { q: query, page, source }, signal: controller.signal }).then(({ data }) => {
      setRows(data.data)
      setMeta(data.meta)
    }).catch(err => {
      if (!controller.signal.aborted) setError(err.response?.data?.message || 'Tidak dapat memuat surat jalan. Periksa koneksi Anda.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [query, page, retry, source])

  return <div className={`surat-page ${bongkaran ? 'surat-view-bongkaran' : 'surat-view-regular'}`}>
    <header className="surat-heading"><span className="driver-eyebrow">PORTAL SUPIR</span><h1>Surat Jalan</h1><p>Daftar surat jalan yang ditugaskan kepada Anda.</p></header>
    <div className="surat-tabs" role="group" aria-label="Jenis surat jalan">
      <button type="button" aria-pressed={!bongkaran} disabled={pending !== null} onClick={() => changeSource('surat_jalans')}><Truck size={19} /><span>Surat Jalan</span></button>
      <button type="button" aria-pressed={bongkaran} disabled={pending !== null} onClick={() => changeSource('surat_jalan_bongkarans')}><PackageOpen size={19} /><span>Bongkaran</span></button>
    </div>
    <section className="surat-view-banner" aria-labelledby="surat-view-title">
      <div className="surat-view-icon">{bongkaran ? <PackageOpen size={25} /> : <Truck size={25} />}</div>
      <div><h2 id="surat-view-title">{title}</h2><p>{bongkaran ? 'Dokumen penugasan bongkaran Anda.' : 'Dokumen penugasan pengiriman Anda.'}</p></div>
    </section>
    <form className="surat-search" onSubmit={e => { e.preventDefault(); setPage(1); setQuery(search.trim()); setRetry(value => value + 1) }}>
      <Search size={18} aria-hidden="true" /><input aria-label="Cari surat jalan" placeholder="Nomor surat, plat, tujuan, kontainer..." value={search} maxLength={200} onChange={e => setSearch(e.target.value)} /><button type="submit">Cari</button>
    </form>
    {loading ? <p className="surat-message" role="status">Memuat surat jalan...</p> : error ? <div className="surat-message" role="alert"><p>{error}</p><button onClick={() => setRetry(value => value + 1)}><RefreshCw size={16} />Coba lagi</button></div> : <>
      <p className="surat-count">{meta.total} {title.toLowerCase()}{query && <> untuk &ldquo;{query}&rdquo;</>}</p>
      {rows.length === 0 ? <div className="surat-message">{bongkaran ? <PackageOpen size={32} /> : <FileText size={32} />}<h2>{query ? `${title} tidak ditemukan` : `Belum ada ${title.toLowerCase()}`}</h2><p>{query ? 'Coba nomor surat atau kata pencarian lain.' : `${title} yang ditugaskan kepada Anda akan tampil di sini.`}</p></div> :
        <div className="surat-list">{rows.map(row => <article className={`surat-card${row.needs_checkpoint ? ' surat-awaiting-checkpoint' : ''}`} key={documentKey(row)}>
          <span className="surat-source">{row.source === 'surat_jalan_bongkarans' ? 'Bongkaran' : 'Surat jalan'}</span>
          {row.needs_checkpoint && <span className="surat-priority-label">Belum Checkpoint</span>}
          <div className="surat-card-top"><span><FileText size={16} />{date(row.tanggal_surat_jalan)}</span><span className={`surat-status ${['completed', 'cancelled', 'rejected', 'sudah_checkpoint'].includes(row.status || '') ? row.status : ''}`}>{row.status || '-'}</span></div>
          <h2>{row.no_surat_jalan || 'Nomor belum tersedia'}</h2>
          <p className="surat-route"><MapPin size={17} /><span>{row.tujuan_pengiriman || row.tujuan_pengambilan || 'Tujuan belum tersedia'}</span></p>
          <p className="surat-truck"><Truck size={17} />{row.no_plat || 'Plat belum tersedia'}{row.kegiatan && <span> · {row.kegiatan}</span>}</p>
          {row.started_at && <div className={`surat-progress ${row.completed_at ? 'is-complete' : ''}`}>
            <strong>Waktu perjalanan</strong>
            <span>Mulai: {timestamp(row.started_at)}</span>
            {row.completed_at && <span>Selesai: {timestamp(row.completed_at)}</span>}
          </div>}
          {(row.actions?.mulai || row.actions?.selesai) && <div className="surat-actions">
            <button type="button" disabled={pending !== null || !row.actions.mulai} onClick={() => updateProgress(row, 'mulai')}><Play size={17} />{pending === documentKey(row) && row.actions.mulai ? 'Menyimpan...' : 'Mulai'}</button>
            <button type="button" className="surat-finish" disabled={pending !== null || !row.actions.selesai} onClick={() => updateProgress(row, 'selesai')}><CheckCircle2 size={17} />{pending === documentKey(row) && row.actions.selesai ? 'Menyimpan...' : 'Selesai'}</button>
          </div>}
          {notice?.key === documentKey(row) && <p className={`surat-notice ${notice.error ? 'is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
          <details><summary>Lihat detail<ChevronDown size={17} /></summary><dl>
            {([
              ['Pengirim', row.pengirim], ['Jenis barang', row.jenis_barang], ['Supir utama', row.supir], ['Supir kedua', row.supir2],
              ['Tujuan pengambilan', row.tujuan_pengambilan], ['Tujuan pengiriman', row.tujuan_pengiriman], ['Alamat penerima', row.alamat_penerima],
              ['Nomor kontainer', row.no_kontainer], ['Tipe kontainer', row.tipe_kontainer], ['Nomor seal', row.no_seal],
              ['Tanggal muat', date(row.tanggal_muat)], ['Tanggal keberangkatan', date(row.tanggal_berangkat)],
              ['Waktu keberangkatan', row.waktu_berangkat ? timestamp(row.waktu_berangkat) : '-'], ['Aktivitas', row.aktifitas],
            ] as [string, string | null][]).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '-'}</dd></div>)}
          </dl></details>
        </article>)}</div>}
      {meta.last_page > 1 && <nav className="surat-pagination" aria-label="Halaman surat jalan"><button disabled={meta.page <= 1} onClick={() => setPage(meta.page - 1)} aria-label="Halaman sebelumnya"><ChevronLeft size={20} /></button><span>{meta.page} / {meta.last_page}</span><button disabled={meta.page >= meta.last_page} onClick={() => setPage(meta.page + 1)} aria-label="Halaman berikutnya"><ChevronRight size={20} /></button></nav>}
    </>}
  </div>
}

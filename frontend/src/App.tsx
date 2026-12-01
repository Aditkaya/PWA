import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import DashboardLayout from './layouts/DashboardLayout'
import DashboardHome from './components/DashboardHome'
import History from './pages/History/History'
import Profile from './pages/Profile/Profile'
import Login from './pages/Login/Login'
import HrdApproval from './pages/HrdApproval/HrdApproval'
import Amprahan from './pages/Amprahan/Amprahan'
import AmprahanRequest from './pages/Amprahan/AmprahanRequest'
import TandaTerima from './pages/Amprahan/TandaTerima'
import TandaTerimaAsset from './pages/TandaTerimaAsset/TandaTerimaAsset'
import StowagePlan from './pages/StowagePlan/StowagePlan'
import DenahGudang from './pages/DenahGudang/DenahGudang'
import ItAdmin from './pages/ItAdmin/ItAdmin'
import GerakVoyage from './pages/GerakVoyage/GerakVoyage'
import Berita from './pages/Berita/Berita'
import BeritaDetail from './pages/Berita/BeritaDetail'
import TireTreadPattern from './pages/TireTreadPattern/TireTreadPattern'
import PrivateRoute from './routes/PrivateRoute'
import SuratJalan from './pages/SuratJalan/SuratJalan'
import { ToastProvider } from './contexts/ToastContext'
import UpdateNotification from './components/UpdateNotification'
import { APP_BUILD_VERSION } from './version'

function App() {
  console.log('App version:', APP_BUILD_VERSION)
  return (
    <ToastProvider>
      <UpdateNotification />
      <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        
        <Route element={<PrivateRoute />}>
          <Route path="/" element={<DashboardLayout />}>
            <Route index element={<DashboardHome />} />
            <Route path="dashboard-supir" element={<DashboardHome driverPage />} />
            <Route path="surat-jalan" element={<SuratJalan />} />
            <Route path="history" element={<History />} />
            <Route path="profile" element={<Profile />} />
            <Route path="stowage-plan" element={<StowagePlan />} />
            <Route path="denah-gudang" element={<DenahGudang />} />
            <Route path="tire-tread-pattern" element={<TireTreadPattern />} />
            <Route path="hrd/approval" element={<HrdApproval />} />
            <Route path="amprahan" element={<Amprahan />} />
            <Route path="amprahan/request" element={<AmprahanRequest />} />
            <Route path="amprahan/tanda-terima" element={<TandaTerima />} />
            <Route path="amprahan/tanda-terima/detail" element={<Navigate to="/amprahan/tanda-terima" replace />} />
            <Route path="tanda-terima-asset" element={<TandaTerimaAsset />} />
            <Route path="berita" element={<Berita />} />
            <Route path="berita/:id" element={<BeritaDetail />} />
            <Route path="it/admin" element={<ItAdmin />} />
            <Route path="gerak-voyage" element={<GerakVoyage />} />
          </Route>

        </Route>
        
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    </ToastProvider>
  )
}
export default App

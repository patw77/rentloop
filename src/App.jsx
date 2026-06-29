import { useRef, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Outlet, useLocation } from 'react-router-dom'
import { ToastProvider } from './components/Toast'
import { AuthProvider } from './context/AuthContext'
import { ProfileProvider } from './context/ProfileContext'
import { useProfile } from './context/ProfileContext'
import ProtectedRoute from './components/ProtectedRoute'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import DemoBanner from './components/DemoBanner'
import Dashboard from './pages/Dashboard'
import Properties from './pages/Properties'
import Tenants from './pages/Tenants'
import Payments from './pages/Payments'
import Expenses from './pages/Expenses'
import Calendar from './pages/Calendar'
import AnnualSummary from './pages/AnnualSummary'
import Account from './pages/Account'
import Login from './pages/Login'
import Register from './pages/Register'
import ResetPassword from './pages/ResetPassword'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsOfUse from './pages/TermsOfUse'

function AppLayout() {
  const location = useLocation()
  const { profile } = useProfile()
  const mainRef = useRef(null)

  useEffect(() => {
    window.scrollTo(0, 0)
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [location.pathname])

  return (
    <>
      <TopBar />
      <DemoBanner />
      <div className={`flex min-h-screen bg-gray-50 ${profile?.is_demo ? 'pt-[88px]' : 'pt-12'}`}>
        <Sidebar />
        <main ref={mainRef} className="flex-1 overflow-y-auto pb-20 md:pb-0">
          <Outlet />
        </main>
      </div>
    </>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <ProfileProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfUse />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/properties" element={<Properties />} />
                  <Route path="/tenants" element={<Tenants />} />
                  <Route path="/payments" element={<Payments />} />
                  <Route path="/expenses" element={<Expenses />} />
                  <Route path="/calendar" element={<Calendar />} />
                  <Route path="/annual-summary" element={<AnnualSummary />} />
                  <Route path="/account" element={<Account />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </ProfileProvider>
      </ToastProvider>
    </AuthProvider>
  )
}

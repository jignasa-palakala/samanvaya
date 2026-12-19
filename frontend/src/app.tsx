import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { AuthCallbackPage } from './pages/auth/AuthCallbackPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { SignupPage } from './pages/auth/SignupPage'
import { DashboardPage } from './pages/DashboardPage'
import { EventDetailPage } from './pages/EventDetailPage'
import { GuestManagementPage } from './pages/GuestManagementPage'
import { VenueDesignerPage } from './pages/VenueDesignerPage'
import { RsvpPage } from './pages/RsvpPage'
import { SeatingPlanPage } from './pages/SeatingPlanPage'

function ProtectedDashboard() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <div className="route-loading" role="status">Preparing your planning space…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <DashboardPage />
}

function ProtectedVenueDesignerPage() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <div className="route-loading" role="status">Preparing the venue studio…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <VenueDesignerPage />
}

function ProtectedSeatingPlanPage() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <div className="route-loading" role="status">Preparing the seating plan…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <SeatingPlanPage />
}

function PublicAuthRoutes() {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (!isLoading && user && ['/login', '/signup'].includes(location.pathname)) {
      navigate('/dashboard', { replace: true })
    }
  }, [isLoading, user, location.pathname, navigate])

  if (!isLoading && user && ['/login', '/signup'].includes(location.pathname)) return null
  return (
    <Routes>
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedDashboard />} />
      <Route path="/dashboard" element={<ProtectedDashboard />} />
      <Route path="/events/:eventId" element={<EventDetailPage />} />
      <Route path="/events/:eventId/guests" element={<GuestManagementPage />} />
      <Route path="/events/:eventId/seating" element={<ProtectedSeatingPlanPage />} />
      <Route path="/events/:eventId/venue-designer" element={<ProtectedVenueDesignerPage />} />
      <Route path="/rsvp/:eventId" element={<RsvpPage />} />
      <Route path="/rsvp/:eventId/:guestId" element={<RsvpPage />} />
      <Route path="/*" element={<PublicAuthRoutes />} />
    </Routes>
  )
}

export default App
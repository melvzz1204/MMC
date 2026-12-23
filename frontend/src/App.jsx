import { lazy, Suspense } from 'react'
import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AnalyticsTracker from './components/layout/AnalyticsTracker'
import CookieConsent from './components/layout/CookieConsent'
import Footer from './components/layout/Footer'
import Navbar from './components/layout/Navbar'
import ScrollManager from './components/layout/ScrollManager'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'

const AdminApp = lazy(() => import('./admin/AdminApp'))

function PublicLayout({ children }) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-gold focus:px-5 focus:py-3 focus:text-sm focus:font-bold focus:uppercase focus:tracking-[0.12em] focus:text-ink focus:shadow-lift"
      >
        Skip to main content
      </a>
      <AnalyticsTracker />
      <Navbar />
      {children}
      <Footer />
      <CookieConsent />
    </>
  )
}

function AdminLoading() {
  return (
    <div className="flex min-h-svh items-center justify-center gap-3 bg-canvas text-sm text-steel">
      <LoaderCircle className="h-5 w-5 animate-spin text-blue" aria-hidden="true" />
      Loading the operations dashboard...
    </div>
  )
}

export default function App() {
  const adminElement = (
    <Suspense fallback={<AdminLoading />}>
      <AdminApp />
    </Suspense>
  )

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollManager />
        <Routes>
          <Route path="/admin/*" element={adminElement} />
          <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
          <Route path="*" element={<PublicLayout><NotFoundPage /></PublicLayout>} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  )
}

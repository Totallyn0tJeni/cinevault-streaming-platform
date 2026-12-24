import { domAnimation, LazyMotion, MotionConfig } from 'framer-motion'
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Layout, PageFrame, ProfileGate, RequireAuth } from './components/Layout'
import Home from './pages/Home'
import { AccountProvider } from './state/account'
import { LibraryProvider } from './state/library'
import { ToastProvider } from './state/toast'

// Home ships in the first bundle; everything else is fetched when visited.
const Browse = lazy(() => import('./pages/Browse'))
const Search = lazy(() => import('./pages/Search'))
const Details = lazy(() => import('./pages/Details'))
const Watch = lazy(() => import('./pages/Watch'))
const MyList = lazy(() => import('./pages/MyList'))
const Insights = lazy(() => import('./pages/Insights'))
const Settings = lazy(() => import('./pages/Settings'))
const Profiles = lazy(() => import('./pages/Profiles'))
const Login = lazy(() => import('./pages/auth').then((m) => ({ default: m.Login })))
const Signup = lazy(() => import('./pages/auth').then((m) => ({ default: m.Signup })))
const ForgotPassword = lazy(() => import('./pages/auth').then((m) => ({ default: m.ForgotPassword })))
const ResetPassword = lazy(() => import('./pages/auth').then((m) => ({ default: m.ResetPassword })))
const NotFound = lazy(() => import('./pages/NotFound'))

export function App() {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <AccountProvider>
            <LibraryProvider>
              <Routes>
                <Route element={<PageFrame />}>
                  <Route path="login" element={<Login />} />
                  <Route path="signup" element={<Signup />} />
                  <Route path="forgot-password" element={<ForgotPassword />} />
                  <Route path="reset-password" element={<ResetPassword />} />
                  <Route element={<RequireAuth />}>
                    <Route path="profiles" element={<Profiles />} />
                  </Route>
                  <Route element={<ProfileGate />}>
                    <Route path="watch/movie/:id" element={<Watch mediaType="movie" />} />
                    <Route path="watch/tv/:id/:season/:episode" element={<Watch mediaType="tv" />} />
                  </Route>
                </Route>
                <Route element={<ProfileGate />}>
                  <Route element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="browse" element={<Navigate to="/browse/movie" replace />} />
                    <Route path="browse/movie" element={<Browse key="movie" mediaType="movie" />} />
                    <Route path="browse/tv" element={<Browse key="tv" mediaType="tv" />} />
                    <Route path="search" element={<Search />} />
                    <Route path="movie/:id" element={<Details mediaType="movie" />} />
                    <Route path="tv/:id" element={<Details mediaType="tv" />} />
                    <Route element={<RequireAuth />}>
                      <Route path="my-list" element={<MyList />} />
                      <Route path="settings" element={<Settings />} />
                      <Route path="account/insights" element={<Insights />} />
                    </Route>
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Route>
              </Routes>
            </LibraryProvider>
          </AccountProvider>
        </ToastProvider>
      </MotionConfig>
    </LazyMotion>
  )
}

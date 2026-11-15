import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Brand, People } from './brand'
import { RegistrationForm } from './registration'
import { PrivacyNotice } from './PrivacyNotice'
import { demo, configured } from './storage'
import './styles.css'

const Admin = lazy(() => import('./admin'))
function App() {
  const [route, setRoute] = useState(location.hash.slice(1))
  useEffect(() => {
    const update = () => {
      setRoute(location.hash.slice(1))
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  const registering = route === 'individual' || route === 'household'
  const isWelcome = !registering && route !== 'admin' && route !== 'privacy'
  return (
    <div className={isWelcome ? 'site site-welcome' : 'site'}>
      <a
        className="skip"
        href="#content"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById('content')?.focus()
        }}
      >
        Skip to content
      </a>
      {demo && <div className="notice">Demo · Use fictional information only</div>}
      {!demo && !configured && (
        <div className="notice">Registration is offline while the church sets up this site.</div>
      )}
      <main id="content" tabIndex={-1}>
        {route === 'admin' ? (
          <Suspense fallback={<p className="panel">Loading dashboard…</p>}>
            <Admin />
          </Suspense>
        ) : registering ? (
          <RegistrationForm key={route} type={route} />
        ) : route === 'privacy' ? (
          <>
            <Brand />
            <PrivacyNotice />
            <div className="return">
              <a href="#">← Back to welcome</a>
            </div>
          </>
        ) : (
          <div className="welcome">
            <Brand large />
            <section className="welcome-copy">
              <h1>Welcome!</h1>
              <p>
                Help us keep our church family connected
                <br className="wide" /> by updating your information.
              </p>
            </section>
            <div className="choices">
              {(
                [
                  ['individual', 'Myself', 'Register myself'],
                  ['household', 'My Household', 'Register my household'],
                ] as const
              ).map(([id, label, action]) => (
                <a className="choice" key={id} href={'#' + id}>
                  <People household={id === 'household'} />
                  <span>
                    <strong>{label}</strong>
                    <small>{action}</small>
                  </span>
                  <span className="arrow" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <path
                        d="M4 10h12m-5-5 5 5-5 5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                </a>
              ))}
            </div>
            <p className="welcome-privacy">
              <span aria-hidden="true">◆</span> Only authorized church administrators can access
              submitted information. <a href="#privacy">Privacy notice</a>
            </p>
          </div>
        )}
      </main>
      <footer>
        <span>Grace City Church</span>
        <a href="#privacy">Privacy notice</a>
        <a href="#admin">Admin sign-in</a>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

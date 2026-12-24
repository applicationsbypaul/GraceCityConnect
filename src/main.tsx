import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import { Brand, People } from './brand'
import { RegistrationForm } from './registration'
import { PrivacyNotice } from './PrivacyNotice'
import { demo, configured, memberAccounts } from './storage'
import { useMemberIdentity } from './memberSession'
import './styles.css'

const Admin = lazy(() => import('./admin'))
const Member = lazy(() => import('./member'))
function App() {
  const identity = useMemberIdentity()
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
  const isWelcome = !registering && route !== 'admin' && route !== 'privacy' && route !== 'member'
  function handleSkipToContent(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    document.getElementById('content')?.focus()
  }

  return (
    <div className={isWelcome ? 'site site-welcome' : 'site'}>
      <a className="skip" href="#content" onClick={handleSkipToContent}>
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
        ) : route === 'member' && memberAccounts ? (
          <Suspense fallback={<p className="panel">Loading your account.</p>}>
            <Member />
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
              <p className="eyebrow">YOUR CHURCH. YOUR COMMUNITY.</p>
              <h1>
                A place to belong.
                <br />
                <span>A way to stay connected.</span>
              </h1>
              <p>
                Keep your details up to date, share your ministry interests,
                <br className="wide" /> and help us care for your household.
              </p>
            </section>
            <div className="welcome-start">
              <div>
                <p className="eyebrow">LET’S GET CONNECTED</p>
                <h2>Start with you. Include your family.</h2>
              </div>
              {memberAccounts && (
                <a className="welcome-signin" href="#member">
                  {identity ? 'Open My household' : 'Already registered? Sign in'}{' '}
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </div>
            <div className="choices">
              {(
                [
                  ['individual', 'Myself', 'Register myself'],
                  ['household', 'My Household', 'Register my household'],
                ] as const
              ).map(([id, label, action]) => (
                <a className="choice" key={id} href={'#' + id}>
                  <People household={id === 'household'} />
                  <span className="choice-copy">
                    <strong>{label}</strong>
                    <small>{action}</small>
                    <span className="choice-description">
                      {id === 'individual'
                        ? 'Your details, interests, and emergency contact.'
                        : 'One place for everyone in your household.'}
                    </span>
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
              <span aria-hidden="true">◆</span> Your information is private. Approved church
              administrators and a verified account owner can access their linked registration.{' '}
              <a href="#privacy">Privacy notice</a>
            </p>
          </div>
        )}
      </main>
      <footer>
        <span>Grace City Church</span>
        <a href="#privacy">Privacy notice</a>
        {memberAccounts && <a href="#member">{identity ? 'My household' : 'Member sign-in'}</a>}
        <a href="#admin">Admin sign-in</a>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

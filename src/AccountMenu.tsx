import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { signOutMember, useMemberIdentity } from './memberSession'

export function AccountMenu() {
  const identity = useMemberIdentity()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const menuContainerRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!isMenuOpen) {
      return
    }
    function closeOutside(event: PointerEvent) {
      if (!(event.target instanceof Node) || !menuContainerRef.current?.contains(event.target)) {
        setIsMenuOpen(false)
      }
    }
    function closeRoute() {
      setIsMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    window.addEventListener('hashchange', closeRoute)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      window.removeEventListener('hashchange', closeRoute)
    }
  }, [isMenuOpen])
  function toggleMenu() {
    setIsMenuOpen((previous) => !previous)
  }

  function closeMenu() {
    setIsMenuOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      closeMenu()
      menuButtonRef.current?.focus()
    }
  }

  async function handleSignOut() {
    setIsSigningOut(true)
    setSignOutError('')
    try {
      await signOutMember()
      closeMenu()
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setIsSigningOut(false)
    }
  }

  const displayName = identity?.firstName || 'Account'
  const accountLabel = `Signed in${identity?.firstName ? ' as ' + identity.firstName : ''}. Account options`

  if (!identity) {
    return (
      <nav className="account-nav" aria-label="Member account">
        <a className="account-trigger" href="#member">
          <AccountIcon />
          <span>Sign in</span>
        </a>
      </nav>
    )
  }
  return (
    <nav className="account-nav" aria-label="Member account">
      <div ref={menuContainerRef} onKeyDown={handleKeyDown}>
        <button
          ref={menuButtonRef}
          className="account-trigger"
          type="button"
          aria-expanded={isMenuOpen}
          aria-controls="account-options"
          aria-label={accountLabel}
          onClick={toggleMenu}
        >
          <AccountIcon />
          <span className="account-name">{displayName}</span>
          <small>Signed in</small>
        </button>
        {isMenuOpen && (
          <div id="account-options" className="account-options">
            <p className="account-email">{identity.email}</p>
            <a href="#member" onClick={closeMenu}>
              My household
            </a>
            <a href="#privacy" onClick={closeMenu}>
              Privacy notice
            </a>
            <button type="button" disabled={isSigningOut} onClick={handleSignOut}>
              {isSigningOut ? 'Signing out…' : 'Sign out'}
            </button>
            {signOutError && (
              <p className="error" role="alert">
                {signOutError}
              </p>
            )}
          </div>
        )}
      </div>
    </nav>
  )
}

function AccountIcon() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <circle cx="12" cy="7" r="4" />
      <path d="M4 22v-3a8 8 0 0 1 16 0v3" />
    </svg>
  )
}

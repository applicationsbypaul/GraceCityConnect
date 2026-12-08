import { useEffect, useRef, useState } from 'react'
import { siteKey } from '../storage'

type Widget = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
let widgetLoader: Promise<Widget> | undefined
export function Verification({ set: onTokenChange }: { set: (token: string) => void }) {
  const widgetContainerRef = useRef<HTMLDivElement>(null)
  const [hasLoadFailed, setHasLoadFailed] = useState(false)
  useEffect(() => {
    let active = true
    let cleanup: (() => void) | undefined
    widgetLoader ??= new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => {
        const widget = (window as Window & { turnstile?: Widget }).turnstile
        widget ? resolve(widget) : reject()
      }
      script.onerror = reject
      document.head.append(script)
    })
    void widgetLoader
      .then((widget) => {
        if (!active || !widgetContainerRef.current) {
          return
        }
        const id = widget.render(widgetContainerRef.current, {
          sitekey: siteKey,
          action: 'registration',
          size: 'flexible',
          callback: onTokenChange,
          'expired-callback': () => onTokenChange(''),
          'error-callback': () => onTokenChange(''),
        })
        cleanup = () => widget.remove(id)
      })
      .catch(() => {
        if (active) {
          setHasLoadFailed(true)
        }
      })
    return () => {
      active = false
      cleanup?.()
    }
  }, [onTokenChange])
  return (
    <div className="verification">
      <div ref={widgetContainerRef} />
      {hasLoadFailed && (
        <p role="alert">Verification could not load. Refresh the page and try again.</p>
      )}
    </div>
  )
}

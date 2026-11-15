import { useEffect, useRef, useState } from 'react'
import { siteKey } from '../storage'

type Widget = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
let loader: Promise<Widget> | undefined
export function Verification({ set }: { set: (v: string) => void }) {
  const node = useRef<HTMLDivElement>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    let cleanup: (() => void) | undefined
    loader ??= new Promise((resolve, reject) => {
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
    void loader
      .then((widget) => {
        if (!active || !node.current) return
        const id = widget.render(node.current, {
          sitekey: siteKey,
          action: 'registration',
          size: 'flexible',
          callback: set,
          'expired-callback': () => set(''),
          'error-callback': () => set(''),
        })
        cleanup = () => widget.remove(id)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      cleanup?.()
    }
  }, [set])
  return (
    <div className="verification">
      <div ref={node} />
      {failed && <p role="alert">Verification could not load. Refresh the page and try again.</p>}
    </div>
  )
}

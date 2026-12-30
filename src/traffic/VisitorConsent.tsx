// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useState } from 'react'
import './traffic.css'

const measurement = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? ''
const consentKey = 'planit.traffic.v1:' + import.meta.env.BASE_URL + ':' + measurement
const tabKey = consentKey + ':tab'

function privateBrowsingRequested() {
  const preferences = navigator as Navigator & { globalPrivacyControl?: boolean }
  return preferences.globalPrivacyControl === true || ['1', 'yes'].includes(navigator.doNotTrack ?? '')
}

function permitted() {
  try {
    return !privateBrowsingRequested() && localStorage.getItem(consentKey) === 'yes'
  } catch {
    return false
  }
}

function tabId() {
  try {
    const current = sessionStorage.getItem(tabKey)
    if (current && /^[a-f0-9-]{36}$/.test(current)) return current
    const id = crypto.randomUUID()
    sessionStorage.setItem(tabKey, id)
    return id
  } catch {
    return crypto.randomUUID()
  }
}

// The tag runs in a short-lived, opaque-origin document. It cannot inspect
// PlanIT storage, the parent URL, navigation, forms, or workspace contents.
function landingFrame(id: string) {
  if (!/^G-[A-Z0-9]{6,20}$/.test(id)) return ''
  const config = JSON.stringify({
    client_id: tabId(),
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_title: 'PlanIT',
    page_location: new URL(import.meta.env.BASE_URL, location.origin).href,
    page_referrer: '',
  }).replaceAll('<', '\\u003c')
  return `<!doctype html><meta name="referrer" content="no-referrer">
    <script>
      window.dataLayer = []
      function gtag(){dataLayer.push(arguments)}
      gtag('consent', 'default', {
        analytics_storage: 'granted', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied'
      })
      gtag('js', new Date())
      gtag('config', '${id}', ${config})
      gtag('event', 'page_view', {send_to: '${id}'})
    </script>
    <script async referrerpolicy="no-referrer" src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>`
}

export function VisitorConsent() {
  const [enabled, setEnabled] = useState(permitted)
  const [failed, setFailed] = useState(false)
  const available = /^G-[A-Z0-9]{6,20}$/.test(measurement)
  useEffect(() => {
    if (!available) return
    const update = () => setEnabled(permitted())
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [available])

  useEffect(() => {
    if (!enabled) {
      try {
        sessionStorage.removeItem(tabKey)
      } catch {
        // Browser storage may be blocked.
      }
    }
    if (!available || !enabled || !permitted() || location.search || !window.isSecureContext) return
    if (!/^(#\/?|#features|#how|#about)?$/.test(location.hash)) return
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.referrerPolicy = 'no-referrer'
    frame.hidden = true
    frame.title = 'Optional landing page count'
    frame.srcdoc = landingFrame(measurement)
    document.body.appendChild(frame)
    const timer = window.setTimeout(() => frame.remove(), 6000)
    return () => {
      window.clearTimeout(timer)
      frame.remove()
    }
  }, [available, enabled])

  if (!available || privateBrowsingRequested()) return null
  function toggle() {
    try {
      if (enabled) localStorage.removeItem(consentKey)
      else localStorage.setItem(consentKey, 'yes')
      setFailed(false)
      setEnabled(permitted())
    } catch {
      setEnabled(false)
      setFailed(true)
    }
  }
  return (
    <aside className="visit-choice" aria-label="Visitor privacy">
      <div>
        <strong>Optional visitor analytics</strong>
        <p>
          Count homepage visits with Google Analytics using a random ID per tab.{' '}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">
            Google’s privacy policy
          </a>
        </p>
        {failed && <p role="alert">This browser could not save your preference.</p>}
      </div>
      <button className="secondary" type="button" onClick={toggle}>
        {enabled ? 'Turn off analytics' : 'Allow analytics'}
      </button>
    </aside>
  )
}

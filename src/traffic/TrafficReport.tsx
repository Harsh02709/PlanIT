// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useRef, useState } from 'react'
import { GoogleAuthProvider, reauthenticateWithPopup, type Auth } from '@firebase/auth'
import { ChartNoAxesColumn } from 'lucide-react'
import './traffic.css'

const property = import.meta.env.VITE_GA_PROPERTY_ID ?? ''
const configured = /^[1-9]\d{0,19}$/.test(property)
const measuring = /^G-[A-Z0-9]{6,20}$/.test(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? '')
const scope = 'https://www.googleapis.com/auth/analytics.readonly'

type Day = { date: string; users: number; views: number }
type Row = { dimensionValues: { value: string }[]; metricValues: { value: string }[] }

// Filter by canonical URL so a shared property cannot mix in unrelated sites.
async function readTraffic(auth: Auth, signal: AbortSignal): Promise<Day[]> {
  const owner = auth.currentUser
  if (!owner || !configured) throw Error('Unavailable')
  const provider = new GoogleAuthProvider().addScope(scope)
  const result = await reauthenticateWithPopup(owner, provider)
  if (signal.aborted || auth.currentUser?.uid !== owner.uid || result.user.uid !== owner.uid) {
    throw Error('Account changed')
  }
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken
  if (!token) throw Error('Missing consent')
  const res = await fetch(
    'https://analyticsdata.googleapis.com/v1beta/properties/' + property + ':runReport',
    {
      method: 'POST',
      signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateRanges: [{ startDate: '6daysAgo', endDate: 'today' }],
        dimensions: [{ name: 'date' }],
        metrics: [{ name: 'totalUsers' }, { name: 'screenPageViews' }],
        dimensionFilter: {
          filter: {
            fieldName: 'pageLocation',
            stringFilter: {
              matchType: 'EXACT',
              value: new URL(import.meta.env.BASE_URL, location.origin).href,
              caseSensitive: true,
            },
          },
        },
        orderBys: [{ dimension: { dimensionName: 'date' }, desc: true }],
        limit: '7',
      }),
    },
  )
  if (!res.ok) throw Error('Report unavailable')
  const data = (await res.json()) as { rows?: Row[] }
  if (auth.currentUser?.uid !== owner.uid || signal.aborted) throw Error('Account changed')
  return (data.rows ?? []).map(({ dimensionValues, metricValues }) => {
    const date = dimensionValues[0].value
    const users = Number(metricValues[0].value)
    const views = Number(metricValues[1].value)
    if (!/^\d{8}$/.test(date) || ![users, views].every((v) => Number.isSafeInteger(v) && v >= 0)) {
      throw Error('Unexpected report format')
    }
    return { date: date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6), users, views }
  })
}

export function TrafficReport({ auth }: { auth: Auth }) {
  const [days, setDays] = useState<Day[]>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  const max = Math.max(1, ...(days ?? []).map((day) => day.views))
  useEffect(() => () => request.current?.abort(), [])
  async function load() {
    if (busy) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setDays(undefined)
    setFailed(false)
    try {
      setDays(await readTraffic(auth, controller.signal))
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <section className="visit-report" aria-label="Visitor analytics">
      <h3>
        <ChartNoAxesColumn size={19} /> Homepage traffic
      </h3>
      <p>Opt-in visits over the last 7 days. No names or emails.</p>
      {!measuring && (
        <p className="visit-disabled">
          Tracking is off. Set <code>VITE_FIREBASE_MEASUREMENT_ID</code> and rebuild.
        </p>
      )}
      {configured ? (
        <>
          <p>Reports may take 48 hours.</p>
          <div className="cluster wrap">
            <button className="secondary" disabled={busy} onClick={load}>
              {busy ? 'Loading report…' : days ? 'Refresh with Google' : 'Load report with Google'}
            </button>
            <a
              href={'https://analytics.google.com/analytics/web/#/p' + property + '/reports/intelligenthome'}
              target="_blank"
              rel="noreferrer"
            >
              Open Google Analytics ↗
            </a>
          </div>
          {failed && (
            <p role="alert">
              Could not load traffic. Check the account, property, Analytics Data API and pop-up permissions.
            </p>
          )}
          {days &&
            (days.length === 0 ? (
              <p role="status">No homepage data returned for this period.</p>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th>Browser IDs</th>
                      <th>Views</th>
                    </tr>
                  </thead>
                  <tbody>
                    {days.map((day) => (
                      <tr key={day.date}>
                        <td>{day.date}</td>
                        <td>{day.users.toLocaleString()}</td>
                        <td>
                          <div className="visit-count">
                            <span aria-hidden="true">
                              <i style={{ width: (day.views / max) * 100 + '%' }} />
                            </span>
                            {day.views.toLocaleString()}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>Each tab uses a random ID. Only days returned by Google Analytics appear.</p>
              </>
            ))}
        </>
      ) : (
        <details className="visit-setup">
          <summary>Connect Google Analytics</summary>
          <ol>
            <li>
              Copy your numeric property ID from{' '}
              <a href="https://analytics.google.com/" target="_blank" rel="noreferrer">
                Google Analytics
              </a>{' '}
              under Admin → Property details.
            </li>
            <li>
              Enable the{' '}
              <a
                href="https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com"
                target="_blank"
                rel="noreferrer"
              >
                Analytics Data API
              </a>{' '}
              and configure Google’s read-only Analytics permission.
            </li>
            <li>
              Set <code>VITE_GA_PROPERTY_ID</code> in your build settings and publish the update.
            </li>
          </ol>
        </details>
      )}
    </section>
  )
}

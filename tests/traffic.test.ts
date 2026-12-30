// PlanIT by Harsh Khatri (@Harsh02709)
// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import type { Auth } from '@firebase/auth'

const { popup, consent } = vi.hoisted(() => ({ popup: vi.fn(), consent: vi.fn() }))
vi.mock('@firebase/auth', () => ({
  GoogleAuthProvider: class {
    addScope(scope: string) {
      consent(scope)
      return this
    }
    static credentialFromResult() {
      return { accessToken: 'test-access' }
    }
  },
  reauthenticateWithPopup: popup,
}))

let VisitorConsent: typeof import('../src/traffic/VisitorConsent').VisitorConsent
let TrafficReport: typeof import('../src/traffic/TrafficReport').TrafficReport
const auth = { currentUser: { uid: 'operator' } } as Auth
const request = vi.fn()

beforeAll(async () => {
  vi.stubEnv('VITE_FIREBASE_MEASUREMENT_ID', 'G-TEST00')
  vi.stubEnv('VITE_GA_PROPERTY_ID', '12345')
  VisitorConsent = (await import('../src/traffic/VisitorConsent')).VisitorConsent
  TrafficReport = (await import('../src/traffic/TrafficReport')).TrafficReport
  vi.unstubAllEnvs()
})
beforeEach(() => {
  history.replaceState(null, '', '/PlanIT/')
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('fetch', request)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

it('starts with no visitor measurement, isolates an opted-in view and revokes on request', () => {
  render(createElement(VisitorConsent))
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
  expect(document.querySelector('iframe')).toBeNull()
  fireEvent.click(screen.getByText('Allow analytics'))
  const frame = document.querySelector('iframe')!
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.referrerPolicy).toBe('no-referrer')
  expect(frame.srcdoc).toContain('G-TEST00')
  expect(frame.srcdoc).toContain('"send_page_view":false')
  expect(frame.srcdoc).toContain('"page_referrer":""')
  expect(sessionStorage.length).toBe(1)
  fireEvent.click(screen.getByText('Turn off analytics'))
  expect(document.querySelector('iframe')).toBeNull()
  expect(sessionStorage.length).toBe(0)
  expect(localStorage.length).toBe(0)
})

it.each(['?oobCode=sensitive', '#/live', '#/demo', '#/invite/private'])(
  'excludes sensitive URLs even after consent (%s)',
  (path) => {
    history.replaceState(null, '', '/PlanIT/' + path)
    render(createElement(VisitorConsent))
    fireEvent.click(screen.getByText('Allow analytics'))
    expect(document.querySelector('iframe')).toBeNull()
    expect(sessionStorage.length).toBe(0)
  },
)

it.each([{ doNotTrack: '1' }, { globalPrivacyControl: true }])('honors browser privacy settings', (value) => {
  vi.stubGlobal('navigator', value)
  render(createElement(VisitorConsent))
  expect(screen.queryByText('Allow analytics')).toBeNull()
  expect(document.querySelector('iframe')).toBeNull()
})

it('requests a filtered seven-day aggregate using fresh Google read consent', async () => {
  history.replaceState(null, '', '/PlanIT/?code=private#/live/operator')
  popup.mockResolvedValueOnce({ user: auth.currentUser })
  request.mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      rows: [{ dimensionValues: [{ value: '20260108' }], metricValues: [{ value: '5' }, { value: '12' }] }],
    }),
  })
  render(createElement(TrafficReport, { auth }))
  expect(request).not.toHaveBeenCalled()
  expect(popup).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Load report with Google'))
  expect(await screen.findByText('2026-01-08')).toBeTruthy()
  expect(screen.getByText('5')).toBeTruthy()
  expect(screen.getByText('12')).toBeTruthy()
  expect(consent).toHaveBeenCalledWith('https://www.googleapis.com/auth/analytics.readonly')
  expect(request).toHaveBeenCalledOnce()
  const [url, options] = request.mock.calls[0]
  expect(url).toBe('https://analyticsdata.googleapis.com/v1beta/properties/12345:runReport')
  expect(options.body).not.toContain('private')
  expect(options.body).not.toContain('operator')
  expect(options.body).not.toContain('test-access')
  expect(options.headers.Authorization).toBe('Bearer test-access')
  expect(JSON.parse(options.body).dateRanges).toEqual([{ startDate: '6daysAgo', endDate: 'today' }])
  expect(sessionStorage.length + localStorage.length).toBe(0)
})

it('rejects a different Google identity before reading traffic', async () => {
  popup.mockResolvedValueOnce({ user: { uid: 'other' } })
  render(createElement(TrafficReport, { auth }))
  fireEvent.click(screen.getByText('Load report with Google'))
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})

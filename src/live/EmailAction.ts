// PlanIT by Harsh Khatri (@Harsh02709)
// Firebase returns email sign-in links to the hosting base, before the hash router.
// Keep the one-time credential in memory only and discard unrelated URL parameters.
let pending = ''
export function captureEmailAction() {
  const url = new URL(location.href)
  if (url.searchParams.get('mode') !== 'signIn') return
  const action = new URL(location.pathname, location.origin)
  for (const key of ['mode', 'oobCode', 'apiKey']) {
    const value = url.searchParams.get(key)
    if (value) action.searchParams.set(key, value)
  }
  pending = action.href
  history.replaceState(null, '', location.pathname + '#/live')
}

export function takeEmailAction() {
  const action = pending
  pending = ''
  return action
}

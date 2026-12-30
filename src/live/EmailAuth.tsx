// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  getIdToken,
  isSignInWithEmailLink,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  type Auth,
  type User,
} from '@firebase/auth'
import { ArrowRight, Eye, EyeOff, Mail } from 'lucide-react'
import { GoogleMark } from '../Landing'
import { Modal } from '../ui'
import { client, emulated, googleLogin } from './client'

interface Action {
  busy: boolean
  run: (task: () => Promise<unknown>) => Promise<void>
  error: string
  setError: (message: string) => void
}

const returnUrl = () => new URL(import.meta.env.BASE_URL, location.origin).href
const continueUrl = () => ({ url: returnUrl() + '#/live' })

export function Verification({
  user,
  status,
  setStatus,
  action: { busy, run, error },
}: {
  user: User
  status: string
  setStatus: (text: string) => void
  action: Action
}) {
  return (
    <>
      <h1>Verify your email</h1>
      <p>
        Open the verification email for <strong>{user.email}</strong>, then return here to continue.
      </p>
      {error ? <p role="alert">{error}</p> : status && <p role="status">{status}</p>}
      <button
        className="primary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await reload(user)
            if (!user.emailVerified)
              throw new Error('Email still unverified. Check your inbox or spam folder.')
            // Force the Firestore token to pick up the verified-email claim before routing.
            await getIdToken(user, true)
            setStatus('')
          })
        }
      >
        I’ve verified my email <ArrowRight size={16} />
      </button>
      <button
        className="secondary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await sendEmailVerification(user, continueUrl())
            setStatus('Another verification email is on its way.')
          })
        }
      >
        Resend verification email
      </button>
    </>
  )
}

const labels = {
  login: 'Sign in with password',
  register: 'Create account',
  link: 'Send sign-in link',
  reset: 'Send reset email',
  confirm: 'Finish signing in',
}
type Mode = 'options' | keyof typeof labels

function AccountPrivacy() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="live-back" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Privacy
      </button>
      {open && (
        <Modal title="Account privacy" close={() => setOpen(false)}>
          <div className="stack">
            <p>
              PlanIT uses Firebase for sign-in. The site owner can see your name, email, sign-in method
              and when you visit while signed in.
            </p>
            <p>
              To help manage access, PlanIT records the workspace, time and type of action, such as
              joining a team or updating tasks. The activity log leaves out task text and messages.
            </p>
            <p>These records stay in Firebase until the site owner removes them.</p>
          </div>
        </Modal>
      )}
    </>
  )
}

export function SignIn({
  auth,
  ownerSignIn,
  link,
  clearLink,
  remember,
  setVerification,
  action: { run, busy, error, setError },
}: {
  auth: Auth
  ownerSignIn: boolean
  link: string
  clearLink: () => void
  remember: boolean
  setVerification: (notice: string) => void
  action: Action
}) {
  const [mode, setMode] = useState<Mode>(link ? 'confirm' : 'options')
  const [persistent, setPersistent] = useState(remember)
  const [testName, setTestName] = useState('')
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState('')
  const [reveal, setReveal] = useState(false)
  const passwordMode = mode === 'login' || mode === 'register'
  const inInvite = location.hash.startsWith('#/invite/')

  function change(next: Mode) {
    setNotice('')
    setError('')
    setReveal(false)
    setMode(next)
    if (link) clearLink()
  }

  async function submit(password: string) {
    const address = email.trim()
    setNotice('')
    switch (mode) {
      case 'login':
        return signInWithEmailAndPassword(auth, address, password)
      case 'register': {
        const { user } = await createUserWithEmailAndPassword(auth, address, password)
        await sendEmailVerification(user, continueUrl())
        setVerification('Verification email sent.')
        return
      }
      case 'reset':
        try {
          await sendPasswordResetEmail(auth, address, continueUrl())
        } catch (e) {
          // Keep responses neutral even when provider enumeration protection is off.
          if ((e as { code?: string }).code !== 'auth/user-not-found') throw e
        }
        setNotice('If the address has an account, check your inbox for a password reset link.')
        return
      case 'link':
        // Never send an invitation, an email address or the current page URL as continuation state.
        await sendSignInLinkToEmail(auth, address, { url: returnUrl(), handleCodeInApp: true })
        setNotice(
          'Check your inbox for a one-time sign-in link.' +
            (inInvite ? ' After signing in, paste your original invitation into Join by invitation.' : ''),
        )
        return
      case 'confirm':
        if (
          !isSignInWithEmailLink(auth, link) ||
          (!emulated && new URL(link).searchParams.get('apiKey') !== auth.app.options.apiKey)
        ) {
          throw new Error('This sign-in link is invalid. Request a new link.')
        }
        await signInWithEmailLink(auth, address, link)
        clearLink()
    }
  }

  return (
    <>
      {mode === 'options' && (
        <>
          <form
            className="google-login"
            onSubmit={(e) => {
              e.preventDefault()
              void run(() => googleLogin(auth, testName))
            }}
          >
            {emulated && (
              <label>
                Test name
                <input required value={testName} onChange={(e) => setTestName(e.target.value)} />
              </label>
            )}
            <button type="submit" className="secondary" disabled={busy}>
              {emulated ? (
                'Sign in to emulator'
              ) : (
                <>
                  <GoogleMark /> {busy ? 'Please wait…' : 'Continue with Google'}
                </>
              )}
            </button>
          </form>
          {!ownerSignIn && (
            <button type="button" className="primary" disabled={busy} onClick={() => change('login')}>
              <Mail /> Continue with email
            </button>
          )}
        </>
      )}
      {mode === 'link' && <p>We’ll email you a single-use link to sign in without a password.</p>}
      {mode === 'reset' && <p>Enter your account email to reset your password.</p>}
      {mode === 'confirm' && (
        <p>
          Confirm the email address that received your sign-in link.
          {auth.currentUser && ' Continuing will replace the current session.'}
        </p>
      )}
      {mode !== 'options' && (
        <form
          key={mode}
          className="email-form"
          onSubmit={(e) => {
            e.preventDefault()
            const password = new FormData(e.currentTarget).get('password')
            void run(() => submit(typeof password === 'string' ? password : ''))
          }}
        >
          <label>
            Email address
            <input
              type="email"
              name="email"
              required
              autoComplete="username"
              value={email}
              placeholder="you@example.com"
              disabled={busy}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {passwordMode && (
            <div className="email-password">
              <label htmlFor="planit-password">Password</label>
              {mode === 'login' && (
                <button type="button" className="live-back" disabled={busy} onClick={() => change('reset')}>
                  Forgot password?
                </button>
              )}
              <div>
                <input
                  id="planit-password"
                  name="password"
                  required
                  type={reveal ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  disabled={busy}
                  minLength={mode === 'register' ? 8 : undefined}
                  placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                />
                <button
                  type="button"
                  className="ghost icon"
                  aria-label={reveal ? 'Hide password' : 'Show password'}
                  onClick={() => setReveal(!reveal)}
                >
                  {reveal ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Please wait…' : labels[mode]} <ArrowRight size={16} />
          </button>
          {mode === 'login' && (
            <button className="secondary" disabled={busy} type="button" onClick={() => change('link')}>
              <Mail /> Email me a one-time link
            </button>
          )}
        </form>
      )}
      <div className="spread wrap sign-in-preferences">
        {(mode === 'options' || passwordMode || (mode === 'confirm' && !auth.currentUser)) && (
          <label>
            <input
              type="checkbox"
              disabled={busy}
              checked={persistent}
              onChange={(e) => {
                const checked = e.target.checked
                void run(async () => {
                  await client(checked)
                  setPersistent(checked)
                })
              }}
            />
            Stay signed in
          </label>
        )}
        <AccountPrivacy />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="email-options">
        {ownerSignIn ? (
          <a href="#/live">Workspace sign-in</a>
        ) : mode === 'options' ? (
          <>
            New to Plan-IT?{' '}
            <button type="button" disabled={busy} onClick={() => change('register')}>
              Create account
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => change(mode === 'reset' || mode === 'link' ? 'login' : 'options')}
          >
            Back to sign in
          </button>
        )}
      </div>
      {mode === 'reset' && !emulated && (
        <a href="https://accounts.google.com/signin/recovery" rel="noopener noreferrer" target="_blank">
          Recover your Google account
        </a>
      )}
    </>
  )
}

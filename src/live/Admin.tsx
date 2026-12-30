// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useState } from 'react'
import { Check, Copy, Link2, UserRoundCog } from 'lucide-react'
import { limits } from '../model'
import { admin, message, type Actor, type Data, type Invitation } from './client'
import { invite, membership, revoke, saveProject, updateProfile, watchInvites } from './repository'

export default function Admin({ actor, data, email }: { actor: Actor; data: Data; email: string }) {
  const { space, me, db } = actor
  const canAdmin = admin(space, me.id)
  const owner = me.role === 'Owner'
  const [invites, setInvites] = useState<(Invitation & { id: string })[]>([])
  const [link, setLink] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [selected, setSelected] = useState('')
  const manageable = data.projects.filter((p) => canAdmin || p.leaders.includes(me.id))
  const p = manageable.find((item) => item.id === selected) || manageable[0]
  useEffect(() => {
    if (canAdmin) return watchInvites({ db, space, me }, setInvites, (e) => setError(message(e)))
  }, [canAdmin, db, space, me])
  async function run(action: () => Promise<unknown>, success: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(success)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function remove(id: string, name: string) {
    if (data.projects.some((project) => project.people.includes(id))) {
      setError('Reassign tasks and remove this person from all projects first.')
      return
    }
    if (
      window.confirm(
        'Remove ' + name + ' from ' + space.name + '? This permanently revokes membership for this account.',
      )
    ) {
      void run(() => membership(actor, id, 'remove'), 'Access revoked.')
    }
  }
  const waiting = data.people.find((person) => person.id === space.nextOwner)
  const pending = invites.filter((i) => !i.claimedBy && !i.revoked && i.expiresAt.toMillis() > Date.now())
  return (
    <section className="live-admin">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {waiting && (owner || waiting.id === me.id) && (
        <div className="live-block">
          <h3>Ownership transfer</h3>
          {owner ? (
            <>
              <p>Waiting for {waiting.name} to accept ownership. You remain responsible until they agree.</p>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => run(() => membership(actor, '', 'offer'), 'Transfer cancelled.')}
              >
                Cancel transfer
              </button>
            </>
          ) : (
            <>
              <p>The owner has invited you to take responsibility for this workspace.</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Become the owner of ' + space.name + '? The previous owner will become a member.',
                    )
                  ) {
                    void run(() => membership(actor, me.id, 'accept'), 'Ownership transferred.')
                  }
                }}
              >
                Accept ownership
              </button>
            </>
          )}
        </div>
      )}
      {canAdmin && (
        <div className="live-block">
          <h3>
            <Link2 size={18} /> Invite a member
          </h3>
          <p>
            Share a single-use link privately. It expires in 48 hours. Add new members to projects after they
            join.
          </p>
          <button
            className="primary"
            disabled={busy || data.people.length >= limits.people}
            onClick={() =>
              run(async () => {
                setLink(await invite(actor))
                setCopied(false)
              }, 'Your private link is ready. Copy it before leaving this page.')
            }
          >
            Create invite link
          </button>
          {link && (
            <div className="live-row">
              <input
                aria-label="Invitation link"
                readOnly
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(link)
                    setCopied(true)
                  }, 'Invitation copied.')
                }
              >
                {copied ? <Check size={16} /> : <Copy size={16} />} Copy link
              </button>
            </div>
          )}
          {pending.map((i) => (
            <div className="live-row" key={i.id}>
              <span>Expires {i.expiresAt.toDate().toLocaleString()}</span>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Revoke the invitation expiring ' + i.expiresAt.toDate().toLocaleString() + '?',
                    )
                  ) {
                    void run(async () => {
                      await revoke(actor, i.id)
                      setLink('')
                    }, 'Invitation revoked.')
                  }
                }}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
      {p && (
        <div className="live-block">
          <h3>Project access</h3>
          <label>
            Choose project
            <select value={p.id} onChange={(e) => setSelected(e.target.value)}>
              {manageable.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            Owners and admins manage all projects. A leader can manage tasks and review other people’s work in
            the selected project.
          </p>
          {data.people.map((person) => {
            const id = person.id
            const value = p.leaders.includes(id) ? 'Leader' : p.people.includes(id) ? 'Member' : 'No access'
            const fixed = admin(space, id)
            return (
              <div className="live-row" key={id}>
                <span>{person.name}</span>
                {fixed ? (
                  <strong>{person.role}</strong>
                ) : (
                  <select
                    aria-label={person.name + ' project access'}
                    disabled={busy || (!canAdmin && value === 'Leader')}
                    value={value}
                    onChange={(e) => {
                      const next = e.target.value
                      if (
                        next === 'No access' &&
                        !window.confirm('Remove ' + person.name + ' from ' + p.name + '?')
                      )
                        return
                      const people = p.people.filter((u) => u !== id)
                      const leaders = p.leaders.filter((u) => u !== id)
                      if (next !== 'No access') people.push(id)
                      if (next === 'Leader') leaders.push(id)
                      void run(
                        () => saveProject(actor, data, { ...p, people, leaders }),
                        'Project access updated.',
                      )
                    }}
                  >
                    <option>No access</option>
                    <option>Member</option>
                    {(canAdmin || value === 'Leader') && <option>Leader</option>}
                  </select>
                )}
              </div>
            )
          })}
        </div>
      )}
      {canAdmin && data.people.length > 1 && (
        <div className="live-block">
          <h3>
            <UserRoundCog size={18} /> Workspace roles
          </h3>
          {data.people
            .filter((person) => person.id !== me.id && person.role !== 'Owner')
            .map((person) => (
              <div key={person.id} className="live-row">
                <span>
                  {person.name} · {person.role}
                </span>
                {owner && (
                  <>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        const promote = person.role !== 'Admin'
                        if (
                          window.confirm(
                            (promote ? 'Grant workspace admin rights to ' : 'Revoke admin rights for ') +
                              person.name +
                              '?',
                          )
                        ) {
                          void run(
                            () => membership(actor, person.id, promote ? 'promote' : 'demote'),
                            'Role updated.',
                          )
                        }
                      }}
                    >
                      {person.role === 'Admin' ? 'Revoke admin' : 'Make admin'}
                    </button>
                    {!waiting && (
                      <button
                        disabled={busy}
                        className="secondary"
                        onClick={() => {
                          if (
                            window.confirm(
                              'Offer ownership of ' +
                                space.name +
                                ' to ' +
                                person.name +
                                '? You will lose owner access when they accept.',
                            )
                          ) {
                            void run(() => membership(actor, person.id, 'offer'), 'Transfer offered.')
                          }
                        }}
                      >
                        Offer ownership
                      </button>
                    )}
                  </>
                )}
                {person.role === 'Member' && person.id !== space.nextOwner && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => remove(person.id, person.name)}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
        </div>
      )}
      <form
        className="live-block"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          void run(
            () =>
              updateProfile(actor, {
                name: String(form.get('display')).trim(),
                hours: Number(form.get('hours')),
                title: String(form.get('title')),
                skills: String(form.get('skills')),
                zone: String(form.get('zone')),
              }),
            'Profile saved.',
          )
        }}
      >
        <h3>Your workspace profile</h3>
        <p>{email} · Visible only to you</p>
        <p>Joined {me.joinedAt.toDate().toLocaleDateString()}</p>
        <label>
          Display name
          <input required maxLength={80} defaultValue={me.name} name="display" />
        </label>
        <label>
          Job title
          <input maxLength={80} defaultValue={me.title} name="title" />
        </label>
        <label>
          Skills
          <input maxLength={500} defaultValue={me.skills} name="skills" />
        </label>
        <label>
          Hours per workday
          <input type="number" min={0} max={24} step={0.25} required defaultValue={me.hours} name="hours" />
        </label>
        <label>
          Time zone
          <input required maxLength={100} defaultValue={me.zone} name="zone" />
        </label>
        <button className="secondary" disabled={busy}>
          Save profile
        </button>
      </form>
    </section>
  )
}

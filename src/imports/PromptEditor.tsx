import { useRef, useState } from 'react'
import { ArrowRight, Copy } from 'lucide-react'
import type { Person } from '../model'
import { type Brief, buildPrompt, weekdays } from './prompt'

export function CopyText({ value, label, short = false }: { value: string; label: string; short?: boolean }) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Copied.')
    } catch {
      field.current?.focus()
      field.current?.select()
      setMessage('Text selected. Use your device’s Copy command.')
    }
  }
  return (
    <div className="import-copy">
      <textarea readOnly ref={field} aria-label={label + ' preview'} value={value} rows={short ? 3 : 13} />
      <div className="import-bar">
        <button type="button" className="secondary" onClick={copy}>
          <Copy size={15} />
          {label}
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  )
}

interface PromptProps {
  people: Person[]
  value: Brief
  onChange: (brief: Brief) => void
  onReturn: () => void
}

export function PromptEditor({ people, value, onChange, onReturn }: PromptProps) {
  const update = (next: Partial<Brief>) => onChange({ ...value, ...next })
  let instructions = '',
    issue = ''
  try {
    instructions = buildPrompt(value, people)
  } catch (error) {
    issue = (error as Error).message
  }
  return (
    <div className="import-stack">
      <div>
        <h2>Build a planning prompt</h2>
        <p>
          Copy these instructions into a tool of your choice, then bring back its CSV. Nothing is sent
          automatically. Leave private details out.
        </p>
      </div>
      <div className="import-fields">
        <label>
          Goal
          <input
            value={value.goal}
            maxLength={200}
            placeholder="Launch a portfolio"
            onChange={(e) => update({ goal: e.target.value })}
          />
        </label>
        <label>
          Scope
          <input
            value={value.scope}
            maxLength={500}
            placeholder="Home page, case studies and contact form"
            onChange={(e) => update({ scope: e.target.value })}
          />
        </label>
        <label>
          Start date
          <input type="date" value={value.start} onChange={(e) => update({ start: e.target.value })} />
        </label>
        <label>
          Duration in working days
          <input
            type="number"
            min={1}
            max={3650}
            value={value.duration || ''}
            onChange={(e) => update({ duration: +e.target.value })}
          />
        </label>
      </div>
      <fieldset>
        <legend>Working days</legend>
        <div className="import-bar">
          {[1, 2, 3, 4, 5, 6, 0].map((day) => {
            const chosen = value.days.includes(day)
            return (
              <button
                type="button"
                className="secondary"
                aria-pressed={chosen}
                key={day}
                onClick={() =>
                  update({ days: chosen ? value.days.filter((d) => d !== day) : [...value.days, day] })
                }
              >
                {weekdays[day].slice(0, 3)}
              </button>
            )
          })}
        </div>
      </fieldset>
      <details className="import-team">
        <summary>
          Team aliases, roles, skills and availability (
          {people.filter((p) => value.team[p.id]?.include).length})
        </summary>
        <p>
          Aliases map back to these people while this page stays open. Names are excluded by default. Enter
          only public skills and roles.
        </p>
        <label className="import-checkbox">
          <input
            type="checkbox"
            checked={value.useNames}
            onChange={(e) => update({ useNames: e.target.checked })}
          />{' '}
          Include real names in the prompt
        </label>
        {people.map((person) => {
          const item = value.team[person.id]
          if (!item) return null
          const edit = (patch: Partial<typeof item>) =>
            update({ team: { ...value.team, [person.id]: { ...item, ...patch } } })
          return (
            <div className="import-person" key={person.id}>
              <label className="import-checkbox">
                <input
                  type="checkbox"
                  checked={item.include}
                  onChange={(e) => edit({ include: e.target.checked })}
                />
                {person.name}
              </label>
              <label>
                Alias
                <input
                  disabled={!item.include || value.useNames}
                  value={item.alias}
                  maxLength={40}
                  onChange={(e) => edit({ alias: e.target.value })}
                />
              </label>
              <label>
                Role
                <input
                  disabled={!item.include}
                  value={item.role}
                  maxLength={60}
                  onChange={(e) => edit({ role: e.target.value })}
                />
              </label>
              <label>
                Skills
                <input
                  disabled={!item.include}
                  value={item.skills}
                  maxLength={120}
                  onChange={(e) => edit({ skills: e.target.value })}
                />
              </label>
              <label>
                Hours/day
                <input
                  disabled={!item.include}
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  value={item.hours}
                  onChange={(e) => edit({ hours: +e.target.value })}
                />
              </label>
            </div>
          )
        })}
      </details>
      <div>
        <h3>Review the exact text</h3>
        {issue ? <p role="status">{issue}</p> : <CopyText value={instructions} label="Copy instructions" />}
      </div>
      <div>
        <button type="button" className="primary" onClick={onReturn}>
          Bring back CSV <ArrowRight size={16} />
        </button>
      </div>
    </div>
  )
}

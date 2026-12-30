// PlanIT by Harsh Khatri (@Harsh02709)
import { useRef, useState } from 'react'
import { Copy } from 'lucide-react'

export function CopyText({ value, label }: { value: string; label: string }) {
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
      <textarea readOnly ref={field} aria-label={label + ' preview'} value={value} rows={3} />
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

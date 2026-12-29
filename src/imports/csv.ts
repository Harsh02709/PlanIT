import Papa from 'papaparse'
import { limits, type Person, type Task } from '../model'

export const columns = [
  'task_id',
  'task_name',
  'description',
  'assigned_to',
  'priority',
  'duration_days',
  'depends_on',
  'category',
] as const
export type Fields = Record<(typeof columns)[number], string>
export type Aliases = Record<string, string>
export interface Draft extends Fields {
  row: number
  assignee: string
  issue: string
}

export const key = (value: string) => value.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()
const binary = (value: string) => /[\p{Cc}]/u.test(value.replace(/[\n\r\t]/g, ''))
export const unsafeCell = (value: string) =>
  /^\s*[=+@-]/.test(value.normalize('NFKC')) || /^[\t\r\n]/.test(value)
const safeCell = (value: string) => (unsafeCell(value) ? "'" + value : value)

function checkSize(bytes: number) {
  if (bytes > limits.bytes) throw Error('CSV files must be 1 MB or smaller.')
}

export async function readCSVFile(file: File) {
  if (!/\.csv$/i.test(file.name)) throw Error('Choose a .csv file. Export spreadsheets as UTF-8 CSV first.')
  checkSize(file.size)
  const contents = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(contents)
  } catch {
    throw Error('This file is not UTF-8 text. Save it as UTF-8 CSV and try again.')
  }
}

export function parseCSV(text: string): Fields[] {
  checkSize(new TextEncoder().encode(text).byteLength)
  if (binary(text)) throw Error('The CSV contains binary or control characters.')
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, '').trimEnd(), {
    delimiter: ',',
    preview: limits.rows + 2,
  })
  if (parsed.errors.length) {
    const { row, message } = parsed.errors[0]
    throw Error(`Check CSV row ${(row ?? 0) + 1}. ${message}`)
  }
  const [header, ...rows] = parsed.data
  if (!header || header.length !== columns.length || columns.some((field, i) => field !== header[i])) {
    throw Error(
      'The eight headers must match the blank template in order. Download it and replace your first row.',
    )
  }
  if (!rows.length) throw Error('Add at least one task below the header.')
  if (rows.length > limits.rows) throw Error(`Import up to ${limits.rows} tasks at a time.`)
  return rows.map((cells, i) => {
    if (cells.length !== columns.length)
      throw Error(
        `Row ${i + 2} has ${cells.length} columns. Use eight columns and quote fields containing commas.`,
      )
    return Object.fromEntries(columns.map((field, j) => [field, cells[j].trim()])) as Fields
  })
}

export function matchRows(rows: Fields[], people: Person[], aliases: Aliases = {}): Draft[] {
  return rows.map((fields, i) => {
    const name = key(fields.assigned_to)
    const matches = name
      ? people.filter((person) =>
          [key(person.name), key(person.name).split(' ')[0], key(aliases[person.id] || '')].includes(name),
        )
      : []
    const issue =
      name && matches.length !== 1
        ? `${matches.length ? 'Ambiguous' : 'Unknown'} name “${fields.assigned_to.slice(0, 80)}”. Choose a person or Unassigned.`
        : ''
    return { ...fields, row: i + 2, assignee: matches.length === 1 ? matches[0].id : '', issue }
  })
}

export function parseLines(text: string, existing: Task[]): Draft[] {
  checkSize(new TextEncoder().encode(text).byteLength)
  if (binary(text)) throw Error('Paste task titles as plain text.')
  const lines = text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length || lines.length > limits.rows)
    throw Error(`Enter 1 to ${limits.rows} task titles, one per line.`)
  const taken = new Set(existing.map((t) => key(t.code)))
  let counter = 0
  return lines.map((line, i) => {
    let code
    do {
      code = 'P' + String(++counter).padStart(2, '0')
    } while (taken.has(key(code)))
    return {
      row: i + 1,
      task_id: code,
      task_name: line.replace(/^[-*•]\s+/, ''),
      description: '',
      priority: 'Medium',
      duration_days: '1',
      depends_on: '',
      category: '',
      assigned_to: '',
      assignee: '',
      issue: '',
    }
  })
}

export function toCSV(tasks: Task[], people: Person[]) {
  const codes = new Map(tasks.map((t) => [t.id, t.code]))
  const names = new Map(people.map((p) => [p.id, p.name]))
  return Papa.unparse({
    fields: [...columns],
    data: tasks.map((task) =>
      [
        task.code,
        task.name,
        task.description,
        names.get(task.assignee) || '',
        task.priority,
        String(task.duration),
        task.depends.map((id) => codes.get(id) || id).join(','),
        task.category,
      ].map(safeCell),
    ),
  })
}

export function exportCSV(tasks: Task[], people: Person[]) {
  const url = URL.createObjectURL(new Blob([toCSV(tasks, people)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'Plan-IT-Tasks.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

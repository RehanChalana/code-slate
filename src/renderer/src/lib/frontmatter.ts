export type FrontmatterValue = string | string[]

export interface FrontmatterField {
  key: string
  value: FrontmatterValue
}

export interface ParsedDocument {
  fields: FrontmatterField[]
  body: string
}

const FRONTMATTER = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

function unquote(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length >= 2) {
    const first = trimmed[0]
    const last = trimmed[trimmed.length - 1]
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    }
  }
  return trimmed
}

function parseScalar(value: string): string {
  const text = unquote(value.trim())
  if (text === '~' || text.toLowerCase() === 'null') return ''
  return text
}

function parseValue(raw: string): FrontmatterValue {
  const value = raw.trim()
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(',').map((entry) => parseScalar(entry)).filter(Boolean)
  }
  return parseScalar(value)
}

function parseBlock(block: string): FrontmatterField[] {
  const fields: FrontmatterField[] = []
  let current: FrontmatterField | null = null

  for (const line of block.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue

    const listItem = /^\s*-\s+(.*)$/.exec(line)
    if (listItem && current) {
      if (!Array.isArray(current.value)) current.value = current.value ? [current.value] : []
      const item = parseScalar(listItem[1])
      if (item) current.value.push(item)
      continue
    }

    const pair = /^([A-Za-z0-9_.-]+):(?:\s*(.*))?$/.exec(line)
    if (!pair) continue

    const key = pair[1]
    const raw = (pair[2] ?? '').trim()
    current = { key, value: raw ? parseValue(raw) : [] }
    fields.push(current)
  }

  return fields
}

/**
 * Splits YAML frontmatter from a Markdown document without pulling a YAML
 * parser into the renderer. Only the simple mapping/list shapes Code Slate
 * writes (and exports from other editors) are needed for display.
 */
export function parseFrontmatter(source: string): ParsedDocument {
  const match = FRONTMATTER.exec(source)
  if (!match) return { fields: [], body: source }
  return { fields: parseBlock(match[1]), body: source.slice(match[0].length) }
}

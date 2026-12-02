export interface SnippetBody {
  description: string
  code: string
}

function withoutHeading(body: string): string {
  const text = body.replace(/\r\n/g, '\n').trim()
  if (!text) return ''
  const lines = text.split('\n')
  if (/^#\s+/.test(lines[0])) {
    lines.shift()
    while (lines[0] !== undefined && lines[0].trim() === '') lines.shift()
    return lines.join('\n').trim()
  }
  return text
}

export function parseTaskBody(body: string): string {
  return withoutHeading(body)
}

export function parseSnippetBody(body: string): SnippetBody {
  const rest = withoutHeading(body)
  if (!rest) return { description: '', code: '' }
  const match = /(^|\n)(`{3,}|~{3,})([^\n]*)\n([\s\S]*?)\n?\2(?=\n|$)/.exec(rest)
  if (!match) return { description: rest, code: '' }
  const start = match.index + match[1].length
  const end = match.index + match[0].length
  const description = `${rest.slice(0, start)}${rest.slice(end)}`.trim()
  return { description, code: match[4].replace(/\s+$/, '') }
}

export function parseTags(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((tag) => tag.replace(/^#/, '').trim())
    .filter(Boolean)
}

export function tagsToInput(tags: string[]): string {
  return tags.join(', ')
}

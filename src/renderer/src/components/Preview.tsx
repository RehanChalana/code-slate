import { useMemo, type MouseEvent, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import { parseFrontmatter, type FrontmatterField } from '@/lib/frontmatter'

export function preprocessWikiLinks(source: string): string {
  return source.replace(
    /\[\[([^\]|#]+)(?:[|#]([^\]]*))?\]\]/g,
    (_match, rawTarget: string, rawAlias?: string) => {
      const target = rawTarget.trim()
      const label = (rawAlias ?? rawTarget).trim()
      return `[${label}](#/wiki/${encodeURIComponent(target)})`
    }
  )
}

function resolveRelative(fromDir: string, href: string): string {
  const stack = fromDir ? fromDir.split('/') : []
  for (const segment of href.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') stack.pop()
    else stack.push(segment)
  }
  return stack.join('/')
}

export function resolveImageSource(fromDir: string, src?: string): string | undefined {
  if (!src) return undefined
  if (/^(https?:|data:|blob:|codeslate-asset:)/i.test(src)) return src
  const rel = src.startsWith('/') ? src.slice(1) : resolveRelative(fromDir, src)
  if (!rel) return undefined
  return `codeslate-asset://local/${rel.split('/').map(encodeURIComponent).join('/')}`
}

interface Props {
  content: string
  currentPath: string
  onOpenPath: (path: string) => void
  onWikiLink: (target: string) => void
}

const TYPE_TONES: Record<string, string> = {
  note: 'border-accent/30 bg-accent/10 text-accent',
  task: 'border-warn/30 bg-warn/10 text-warn',
  snippet: 'border-accent2/30 bg-accent2/10 text-accent2',
  project: 'border-accent2/30 bg-accent2/10 text-accent2'
}

function MetadataCard({ fields }: { fields: FrontmatterField[] }): ReactNode {
  const visible = fields.filter((field) =>
    Array.isArray(field.value) ? field.value.length > 0 : field.value.trim() !== ''
  )
  if (visible.length === 0) return null

  const typeField = fields.find((field) => field.key === 'type')
  const type = typeof typeField?.value === 'string' && typeField.value ? typeField.value : 'note'
  const tone = TYPE_TONES[type] ?? 'border-line bg-panel text-muted'

  return (
    <section className="mb-6 overflow-hidden rounded-lg border border-line bg-panel2/60">
      <header className="flex items-center gap-2 border-b border-line/70 px-3.5 py-2">
        <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted">
          Metadata
        </span>
        <span className={`rounded border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide ${tone}`}>
          {type}
        </span>
        <span className="ml-auto font-mono text-[9.5px] text-muted/70">frontmatter</span>
      </header>
      <dl className="grid gap-x-6 gap-y-2.5 px-3.5 py-3 sm:grid-cols-2">
        {visible.map((field) => (
          <div key={field.key} className="flex min-w-0 items-baseline gap-2">
            <dt className="w-20 shrink-0 text-[10px] uppercase tracking-wide text-muted">
              {field.key.replace(/[_-]/g, ' ')}
            </dt>
            <dd
              className={`min-w-0 flex-1 text-[12.5px] ${
                field.key === 'title' ? 'font-medium text-fg' : 'text-fg/85'
              }`}
            >
              {Array.isArray(field.value) ? (
                field.key === 'tags' ? (
                  <span className="flex flex-wrap gap-1">
                    {field.value.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent"
                      >
                        {tag}
                      </span>
                    ))}
                  </span>
                ) : (
                  field.value.join(', ')
                )
              ) : (
                field.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function Preview({ content, currentPath, onOpenPath, onWikiLink }: Props): ReactNode {
  const { fields, body } = useMemo(() => parseFrontmatter(content), [content])
  const source = useMemo(() => preprocessWikiLinks(body), [body])
  const currentDir = currentPath.includes('/')
    ? currentPath.slice(0, currentPath.lastIndexOf('/'))
    : ''

  const handleClick = (event: MouseEvent<HTMLAnchorElement>, href?: string): void => {
    if (!href) return
    if (href.startsWith('#/wiki/')) {
      event.preventDefault()
      onWikiLink(decodeURIComponent(href.slice('#/wiki/'.length)))
      return
    }
    if (/^https?:\/\//i.test(href)) {
      event.preventDefault()
      window.open(href, '_blank')
      return
    }
    if (/\.mdx?$/i.test(href)) {
      event.preventDefault()
      onOpenPath(resolveRelative(currentDir, href))
      return
    }
    if (href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return
    // Relative links to attachments open in the system handler.
    event.preventDefault()
    const rel = href.startsWith('/') ? href.slice(1) : resolveRelative(currentDir, href)
    if (rel) void window.api.openInShell(rel)
  }

  return (
    <div className="md px-7 py-5">
      <MetadataCard fields={fields} />
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={{
          a: ({ node: _node, href, children, ...props }) => (
            <a href={href} onClick={(event) => handleClick(event, href)} {...props}>
              {children}
            </a>
          ),
          img: ({ node: _node, src, alt, ...props }) => (
            <img
              src={resolveImageSource(currentDir, src)}
              alt={alt ?? ''}
              loading="lazy"
              {...props}
            />
          )
        }}
      >
        {source}
      </Markdown>
    </div>
  )
}

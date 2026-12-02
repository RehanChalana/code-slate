import { useMemo, type MouseEvent, type ReactNode } from 'react'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'

function preprocessWikiLinks(source: string): string {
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

interface Props {
  content: string
  currentPath: string
  onOpenPath: (path: string) => void
  onWikiLink: (target: string) => void
}

export function Preview({ content, currentPath, onOpenPath, onWikiLink }: Props): ReactNode {
  const source = useMemo(() => preprocessWikiLinks(content), [content])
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
  }

  return (
    <div className="md px-7 py-5">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
        components={{
          a: ({ node: _node, href, children, ...props }) => (
            <a href={href} onClick={(event) => handleClick(event, href)} {...props}>
              {children}
            </a>
          )
        }}
      >
        {source}
      </Markdown>
    </div>
  )
}

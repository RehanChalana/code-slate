import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import { parseFrontmatter } from './frontmatter'
import {
  preprocessWikiLinks,
  resolveImageSource
} from '@/components/Preview'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function assetPathFromUrl(src: string): string | null {
  if (!src.startsWith('codeslate-asset://local/')) return null
  try {
    const url = new URL(src)
    return decodeURIComponent(url.pathname.replace(/^\/+/, ''))
  } catch {
    return null
  }
}

async function embedWorkspaceImages(html: string): Promise<string> {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const images = Array.from(doc.querySelectorAll('img'))
  await Promise.all(
    images.map(async (image) => {
      const src = image.getAttribute('src')
      if (!src) return
      const relative = assetPathFromUrl(src)
      if (!relative) return
      try {
        image.setAttribute('src', await window.api.readAssetDataUrl(relative))
      } catch {
        // Leave the original source if embedding fails.
      }
    })
  )
  return doc.body.innerHTML
}

const EXPORT_CSS = `
:root { color-scheme: light; }
* { box-sizing: border-box; }
body {
  margin: 0;
  background: #ffffff;
  color: #1f2933;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  line-height: 1.65;
}
.note {
  max-width: 780px;
  margin: 0 auto;
  padding: 48px 32px 64px;
  font-size: 16px;
}
h1, h2, h3, h4 { line-height: 1.25; margin: 1.6em 0 0.6em; color: #111827; }
h1 { font-size: 2em; margin-top: 0; }
h2 { font-size: 1.5em; border-bottom: 1px solid #e5e7eb; padding-bottom: 0.25em; }
h3 { font-size: 1.2em; }
p, ul, ol, blockquote, table, pre { margin: 0.9em 0; }
ul, ol { padding-left: 1.4em; }
li { margin: 0.25em 0; }
a { color: #1d4ed8; }
code {
  font-family: ui-monospace, "SFMono-Regular", "Cascadia Code", Menlo, monospace;
  font-size: 0.9em;
  background: #f3f4f6;
  border-radius: 4px;
  padding: 0.12em 0.35em;
}
pre {
  background: #f6f8fa;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 14px 16px;
  overflow-x: auto;
}
pre code { background: transparent; padding: 0; font-size: 0.88em; }
blockquote {
  border-left: 3px solid #d1d5db;
  margin-left: 0;
  padding-left: 14px;
  color: #4b5563;
}
table { border-collapse: collapse; width: 100%; font-size: 0.94em; }
th, td { border: 1px solid #e5e7eb; padding: 7px 10px; text-align: left; }
th { background: #f9fafb; }
hr { border: none; border-top: 1px solid #e5e7eb; margin: 2em 0; }
img { max-width: 100%; border-radius: 6px; }
input[type="checkbox"] { margin-right: 0.45em; accent-color: #2563eb; }
li:has(> input[type="checkbox"]) { list-style: none; margin-left: -1.2em; }
.hljs-keyword, .hljs-selector-tag { color: #7c3aed; }
.hljs-string, .hljs-attr { color: #047857; }
.hljs-comment { color: #6b7280; font-style: italic; }
.hljs-number, .hljs-literal { color: #b45309; }
.hljs-title, .hljs-function { color: #1d4ed8; }
.hljs-type, .hljs-class { color: #0e7490; }
.hljs-built_in { color: #be185d; }
@media print {
  @page { margin: 18mm 16mm; }
  body { background: #fff; }
  .note { max-width: none; padding: 0; }
  a { color: inherit; text-decoration: none; }
}
`

export async function buildExportHtml(
  content: string,
  notePath: string,
  title: string
): Promise<string> {
  const { body } = parseFrontmatter(content)
  const currentDir = notePath.includes('/')
    ? notePath.slice(0, notePath.lastIndexOf('/'))
    : ''
  const source = preprocessWikiLinks(body)
  const markup = renderToStaticMarkup(
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeHighlight, { detect: false, ignoreMissing: true }]]}
      components={{
        a: ({ node: _node, href, children, ...props }) => {
          if (href?.startsWith('#/wiki/')) {
            return <span className="wiki-link">{children}</span>
          }
          if (
            href &&
            !/^[a-z][a-z0-9+.-]*:/i.test(href) &&
            !href.startsWith('#')
          ) {
            return <span>{children}</span>
          }
          return (
            <a href={href} {...props}>
              {children}
            </a>
          )
        },
        img: ({ node: _node, src, alt, ...props }) => (
          <img
            src={resolveImageSource(currentDir, src)}
            alt={alt ?? ''}
            {...props}
          />
        )
      }}
    >
      {source}
    </Markdown>
  )

  const embedded = await embedWorkspaceImages(markup)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${EXPORT_CSS}</style>
</head>
<body>
<article class="note">${embedded}</article>
</body>
</html>
`
}

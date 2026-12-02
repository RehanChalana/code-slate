import { Check, Code2, Copy, Plus } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { Badge, Button } from './ui'

function extractCode(content: string): string {
  const match = /^(?:```|~~~)[^\n]*\n([\s\S]*?)\n(?:```|~~~)/m.exec(content)
  return match?.[1]?.trim() ?? content.trim().slice(0, 400)
}

export function SnippetsView(): ReactNode {
  const docs = useStore((state) => state.docs)
  const openDoc = useStore((state) => state.openDoc)
  const newSnippet = useStore((state) => state.newSnippet)
  const [copied, setCopied] = useState<string | null>(null)
  const [codes, setCodes] = useState<Record<string, string>>({})

  const snippets = useMemo(
    () => Object.values(docs).filter((doc) => doc.type === 'snippet'),
    [docs]
  )
  const signature = snippets.map((snippet) => `${snippet.path}:${snippet.mtimeMs}`).join('|')

  useEffect(() => {
    let alive = true
    const load = async (): Promise<void> => {
      const entries = await Promise.all(
        snippets.map(async (snippet) => {
          try {
            const doc = await window.api.readDoc(snippet.path)
            return [snippet.path, extractCode(doc.content)] as const
          } catch {
            return [snippet.path, ''] as const
          }
        })
      )
      if (alive) setCodes(Object.fromEntries(entries))
    }
    void load()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  const copy = async (path: string, code: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(path)
      window.setTimeout(() => setCopied((value) => (value === path ? null : value)), 1400)
    } catch {
      // Clipboard access can be denied; the user can still select the code.
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-8 py-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Snippets</h1>
            <p className="mt-1 text-sm text-muted">
              Reusable code stored as Markdown files with a language and tags.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => void newSnippet()}>
            <Plus size={14} /> New snippet
          </Button>
        </div>

        {snippets.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-2 rounded-lg border border-dashed border-line py-14 text-center">
            <Code2 size={24} className="text-accent" />
            <p className="text-sm font-medium">No snippets yet</p>
            <p className="max-w-sm text-xs text-muted">
              Create a snippet to keep that retry helper, regex, or shell one-liner one search away.
            </p>
            <Button variant="subtle" size="sm" className="mt-1" onClick={() => void newSnippet()}>
              <Plus size={14} /> Create a snippet
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid gap-3 md:grid-cols-2">
            {snippets.map((snippet) => {
              const code = codes[snippet.path] ?? ''
              return (
                <article
                  key={snippet.path}
                  onClick={() => void openDoc(snippet.path)}
                  className="group cursor-pointer overflow-hidden rounded-lg border border-line bg-panel transition-colors hover:border-accent/40"
                >
                  <header className="flex items-center gap-2 border-b border-line px-3 py-2">
                    <Code2 size={13} className="shrink-0 text-accent" />
                    <h3 className="min-w-0 flex-1 truncate text-[13px] font-medium">{snippet.title}</h3>
                    <Badge>{snippet.language ?? 'text'}</Badge>
                    <button
                      onClick={(event) => {
                        event.stopPropagation()
                        void copy(snippet.path, code)
                      }}
                      className="rounded p-1 text-muted hover:bg-panel2 hover:text-fg"
                      title="Copy code"
                      aria-label={`Copy ${snippet.title}`}
                    >
                      {copied === snippet.path ? (
                        <Check size={13} className="text-accent2" />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  </header>
                  <div className="bg-[#0d1117] px-3 py-3">
                    <pre className="max-h-40 overflow-hidden whitespace-pre-wrap text-[11.5px] leading-relaxed text-[#c9d1d9]">
                      <code>{code || '// empty snippet'}</code>
                    </pre>
                  </div>
                  <footer className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] text-muted">
                    <span className="truncate font-mono">{snippet.path}</span>
                    {snippet.tags.length > 0 ? (
                      <span className="ml-auto shrink-0">
                        {snippet.tags.map((tag) => `#${tag}`).join(' ')}
                      </span>
                    ) : null}
                  </footer>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

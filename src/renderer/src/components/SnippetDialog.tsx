import { Code2, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { parseSnippetBody, parseTags, tagsToInput } from '@/lib/docForms'
import { Button, Modal } from './ui'

interface SnippetForm {
  title: string
  language: string
  tags: string
  description: string
  code: string
}

const emptyForm: SnippetForm = {
  title: '',
  language: 'typescript',
  tags: '',
  description: '',
  code: ''
}

const languages = [
  'typescript',
  'javascript',
  'tsx',
  'jsx',
  'python',
  'go',
  'rust',
  'java',
  'kotlin',
  'c',
  'cpp',
  'csharp',
  'bash',
  'sql',
  'html',
  'css',
  'json',
  'yaml',
  'toml',
  'diff',
  'text'
]

const fieldClass =
  'w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-muted/60 focus:border-accent'
const labelClass =
  'mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted'

export function SnippetDialog(): ReactNode {
  const path = useStore((state) => state.snippetEditorPath)
  const close = useStore((state) => state.closeSnippetEditor)
  const saveSnippet = useStore((state) => state.saveSnippet)
  const deletePath = useStore((state) => state.deletePath)

  const [form, setForm] = useState<SnippetForm>(emptyForm)
  const [loading, setLoading] = useState(false)
  const [loadedPath, setLoadedPath] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!path) {
      setLoadedPath(null)
      return
    }
    let alive = true
    setLoading(true)
    setLoadedPath(null)
    setSaving(false)
    setError(null)
    void window.api
      .readDoc(path)
      .then((doc) => {
        if (!alive) return
        const body = parseSnippetBody(doc.body)
        setForm({
          title: doc.meta.title,
          language: doc.meta.language ?? 'text',
          tags: tagsToInput(doc.meta.tags),
          description: body.description,
          code: body.code
        })
        setLoadedPath(path)
        setLoading(false)
      })
      .catch(() => {
        if (!alive) return
        setError('Could not load this snippet from disk.')
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [path])

  const update = <Key extends keyof SnippetForm,>(key: Key, value: SnippetForm[Key]): void =>
    setForm((previous) => ({ ...previous, [key]: value }))

  const submit = async (): Promise<void> => {
    if (!path || saving || !form.title.trim()) return
    setSaving(true)
    setError(null)
    const ok = await saveSnippet(path, {
      title: form.title,
      language: form.language.trim() || 'text',
      tags: parseTags(form.tags),
      description: form.description,
      code: form.code
    })
    if (!ok) setSaving(false)
  }

  return (
    <Modal open={Boolean(path)} onClose={close} className="max-w-3xl">
      {path ? (
        <div className="flex max-h-[88vh] flex-col">
          <header className="flex items-center gap-2.5 border-b border-line px-5 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent/15 text-accent">
              <Code2 size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">Snippet</h2>
              <p className="truncate font-mono text-[10px] text-muted">{path}</p>
            </div>
            <span className="rounded border border-line bg-panel2 px-2 py-0.5 text-[10px] text-muted">
              managed file
            </span>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {loadedPath === path ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
                  <div>
                    <label className={labelClass} htmlFor="snippet-title">
                      Title
                    </label>
                    <input
                      id="snippet-title"
                      autoFocus
                      value={form.title}
                      onChange={(event) => update('title', event.target.value)}
                      onKeyDown={(event) => {
                        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                          event.preventDefault()
                          void submit()
                        }
                      }}
                      className={fieldClass}
                      placeholder="Reusable helper, regex, shell one-liner…"
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="snippet-language">
                      Language
                    </label>
                    <input
                      id="snippet-language"
                      list="snippet-language-options"
                      value={form.language}
                      onChange={(event) => update('language', event.target.value)}
                      className={fieldClass}
                      placeholder="typescript"
                    />
                    <datalist id="snippet-language-options">
                      {languages.map((language) => (
                        <option key={language} value={language} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className={labelClass} htmlFor="snippet-tags">
                    Tags
                  </label>
                  <input
                    id="snippet-tags"
                    value={form.tags}
                    onChange={(event) => update('tags', event.target.value)}
                    className={fieldClass}
                    placeholder="network, http, retry"
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="snippet-description">
                    Description
                  </label>
                  <textarea
                    id="snippet-description"
                    rows={3}
                    value={form.description}
                    onChange={(event) => update('description', event.target.value)}
                    className={`${fieldClass} resize-y leading-relaxed`}
                    placeholder="When should this be used? Any caveats?"
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="snippet-code">
                    Code
                  </label>
                  <textarea
                    id="snippet-code"
                    rows={13}
                    spellCheck={false}
                    value={form.code}
                    onChange={(event) => update('code', event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Tab') {
                        event.preventDefault()
                        const target = event.currentTarget
                        const start = target.selectionStart
                        const end = target.selectionEnd
                        const next = `${form.code.slice(0, start)}  ${form.code.slice(end)}`
                        update('code', next)
                        window.setTimeout(() => {
                          target.selectionStart = target.selectionEnd = start + 2
                        }, 0)
                      }
                      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                        event.preventDefault()
                        void submit()
                      }
                    }}
                    className={`${fieldClass} resize-y font-mono text-[12.5px] leading-relaxed`}
                    placeholder="Paste the code here."
                  />
                  <p className="mt-1 text-[10px] text-muted">
                    Stored as a fenced code block inside a Markdown file.
                  </p>
                </div>
              </div>
            ) : !error ? (
              <div className="py-12 text-center text-xs text-muted">Loading snippet…</div>
            ) : null}

            {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}
          </div>

          <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
            <Button
              variant="danger"
              size="sm"
              onClick={() => void deletePath(path)}
              title="Delete this snippet"
            >
              <Trash2 size={13} /> Delete
            </Button>
            <span className="ml-auto text-[10px] text-muted">Ctrl/Cmd + Enter to save</span>
            <Button variant="ghost" size="sm" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void submit()}
              disabled={loading || saving || !form.title.trim()}
            >
              {saving ? 'Saving…' : 'Save snippet'}
            </Button>
          </footer>
        </div>
      ) : null}
    </Modal>
  )
}

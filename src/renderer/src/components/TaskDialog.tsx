import { CheckSquare, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Priority, TaskStatus } from '@shared/types'
import { useStore } from '@/store'
import { parseTags, parseTaskBody, tagsToInput } from '@/lib/docForms'
import { Button, Modal } from './ui'

interface TaskForm {
  title: string
  status: TaskStatus
  priority: Priority
  due: string
  project: string
  tags: string
  body: string
}

const emptyForm: TaskForm = {
  title: '',
  status: 'todo',
  priority: 'medium',
  due: '',
  project: '',
  tags: '',
  body: ''
}

const fieldClass =
  'w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-sm text-fg outline-none placeholder:text-muted/60 focus:border-accent'
const labelClass =
  'mb-1 block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted'

const statuses: { value: TaskStatus; label: string }[] = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'todo', label: 'To do' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'done', label: 'Done' }
]

const priorities: Priority[] = ['low', 'medium', 'high', 'urgent']

export function TaskDialog(): ReactNode {
  const path = useStore((state) => state.taskEditorPath)
  const docs = useStore((state) => state.docs)
  const close = useStore((state) => state.closeTaskEditor)
  const saveTask = useStore((state) => state.saveTask)
  const deletePath = useStore((state) => state.deletePath)

  const [form, setForm] = useState<TaskForm>(emptyForm)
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
        const meta = doc.meta
        setForm({
          title: meta.title,
          status: meta.status ?? 'todo',
          priority: meta.priority ?? 'medium',
          due: meta.due ?? '',
          project: meta.project ?? '',
          tags: tagsToInput(meta.tags),
          body: parseTaskBody(doc.body)
        })
        setLoadedPath(path)
        setLoading(false)
      })
      .catch(() => {
        if (!alive) return
        setError('Could not load this task from disk.')
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [path])

  const projectOptions = useMemo(() => {
    const values = new Set<string>()
    for (const doc of Object.values(docs)) {
      if (doc.type === 'project') values.add(doc.title)
      if (doc.type === 'task' && doc.project) values.add(doc.project)
    }
    return [...values].sort((a, b) => a.localeCompare(b))
  }, [docs])

  const update = <Key extends keyof TaskForm,>(key: Key, value: TaskForm[Key]): void =>
    setForm((previous) => ({ ...previous, [key]: value }))

  const submit = async (): Promise<void> => {
    if (!path || saving || !form.title.trim()) return
    setSaving(true)
    setError(null)
    const ok = await saveTask(path, {
      title: form.title,
      status: form.status,
      priority: form.priority,
      due: form.due || undefined,
      project: form.project.trim() || undefined,
      tags: parseTags(form.tags),
      body: form.body
    })
    if (!ok) setSaving(false)
  }

  return (
    <Modal open={Boolean(path)} onClose={close} className="max-w-2xl">
      {path ? (
        <div className="flex max-h-[86vh] flex-col">
          <header className="flex items-center gap-2.5 border-b border-line px-5 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-warn/15 text-warn">
              <CheckSquare size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">Task</h2>
              <p className="truncate font-mono text-[10px] text-muted">{path}</p>
            </div>
            <span className="rounded border border-line bg-panel2 px-2 py-0.5 text-[10px] text-muted">
              managed file
            </span>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {loadedPath === path ? (
              <div className="space-y-4">
                <div>
                  <label className={labelClass} htmlFor="task-title">
                    Title
                  </label>
                  <input
                    id="task-title"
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
                    placeholder="What needs to happen?"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass} htmlFor="task-status">
                      Status
                    </label>
                    <select
                      id="task-status"
                      value={form.status}
                      onChange={(event) => update('status', event.target.value as TaskStatus)}
                      className={fieldClass}
                    >
                      {statuses.map((status) => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="task-priority">
                      Priority
                    </label>
                    <select
                      id="task-priority"
                      value={form.priority}
                      onChange={(event) => update('priority', event.target.value as Priority)}
                      className={fieldClass}
                    >
                      {priorities.map((priority) => (
                        <option key={priority} value={priority}>
                          {priority[0].toUpperCase() + priority.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="task-due">
                      Due date
                    </label>
                    <input
                      id="task-due"
                      type="date"
                      value={form.due}
                      onChange={(event) => update('due', event.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="task-project">
                      Project
                    </label>
                    <input
                      id="task-project"
                      list="task-project-options"
                      value={form.project}
                      onChange={(event) => update('project', event.target.value)}
                      className={fieldClass}
                      placeholder="None"
                    />
                    <datalist id="task-project-options">
                      {projectOptions.map((project) => (
                        <option key={project} value={project} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className={labelClass} htmlFor="task-tags">
                    Tags
                  </label>
                  <input
                    id="task-tags"
                    value={form.tags}
                    onChange={(event) => update('tags', event.target.value)}
                    className={fieldClass}
                    placeholder="golang, emulator"
                  />
                  <p className="mt-1 text-[10px] text-muted">Comma or space separated.</p>
                </div>

                <div>
                  <label className={labelClass} htmlFor="task-body">
                    Details
                  </label>
                  <textarea
                    id="task-body"
                    rows={8}
                    value={form.body}
                    onChange={(event) => update('body', event.target.value)}
                    className={`${fieldClass} resize-y font-mono text-[12.5px] leading-relaxed`}
                    placeholder="Context, checklists, references… Markdown is supported."
                  />
                </div>
              </div>
            ) : !error ? (
              <div className="py-12 text-center text-xs text-muted">Loading task…</div>
            ) : null}

            {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}

            <p className="mt-4 border-t border-line/60 pt-3 text-[10px] leading-relaxed text-muted">
              Code Slate writes the Markdown frontmatter and body for you. Unknown frontmatter keys
              are preserved, so the file stays portable.
            </p>
          </div>

          <footer className="flex items-center gap-2 border-t border-line px-5 py-3">
            <Button
              variant="danger"
              size="sm"
              onClick={() => void deletePath(path)}
              title="Delete this task"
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
              {saving ? 'Saving…' : 'Save task'}
            </Button>
          </footer>
        </div>
      ) : null}
    </Modal>
  )
}

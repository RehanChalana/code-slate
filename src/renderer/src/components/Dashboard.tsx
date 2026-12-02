import {
  ArrowRight,
  CalendarClock,
  CheckSquare,
  Code2,
  FileText,
  FolderKanban,
  Plus,
  Sparkles,
  SquareCheckBig,
  StickyNote,
  Zap
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { DocMeta } from '@shared/types'
import { useStore } from '@/store'
import { Badge, Button, PriorityDot } from './ui'
import { dueInfo, timeAgo } from '@/lib/format'

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function Stat({
  label,
  value,
  icon: Icon,
  accent
}: {
  label: string
  value: number
  icon: typeof FileText
  accent: string
}): ReactNode {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-3">
      <span className={`flex h-9 w-9 items-center justify-center rounded-md ${accent}`}>
        <Icon size={17} />
      </span>
      <div>
        <div className="text-xl font-semibold leading-none tabular-nums">{value}</div>
        <div className="mt-1 text-[11px] text-muted">{label}</div>
      </div>
    </div>
  )
}

function DocRow({ doc, onOpen }: { doc: DocMeta; onOpen: () => void }): ReactNode {
  const Icon = doc.type === 'task' ? CheckSquare : doc.type === 'snippet' ? Code2 : doc.type === 'project' ? FolderKanban : FileText
  return (
    <button
      onClick={onOpen}
      className="flex items-center gap-2.5 border-b border-line/50 px-3 py-2.5 text-left last:border-b-0 hover:bg-panel2"
    >
      <Icon size={14} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate text-[13px]">{doc.title}</span>
      <span className="shrink-0 text-[10px] text-muted">{timeAgo(doc.mtimeMs)}</span>
    </button>
  )
}

export function Dashboard(): ReactNode {
  const docs = useStore((state) => state.docs)
  const name = useStore((state) => state.name)
  const openDoc = useStore((state) => state.openDoc)
  const setView = useStore((state) => state.setView)
  const newNote = useStore((state) => state.newNote)
  const newTask = useStore((state) => state.newTask)
  const newSnippet = useStore((state) => state.newSnippet)
  const setQuickCaptureOpen = useStore((state) => state.setQuickCaptureOpen)

  const list = Object.values(docs)
  const notes = list.filter((doc) => doc.type === 'note' || doc.type === 'doc')
  const tasks = list.filter((doc) => doc.type === 'task')
  const snippets = list.filter((doc) => doc.type === 'snippet')
  const projects = list.filter((doc) => doc.type === 'project')
  const openTasks = tasks.filter((task) => task.status !== 'done')
  const doneTasks = tasks.filter((task) => task.status === 'done')
  const recent = [...list].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 6)
  const dueSoon = tasks
    .filter((task) => task.status !== 'done' && task.due)
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
    .slice(0, 5)
  const projectTasks = (project: DocMeta): number =>
    tasks.filter((task) => task.project === project.title).length

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-8 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
              {name}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{greeting}</h1>
            <p className="mt-1 text-sm text-muted">
              {plural(notes.length, 'note')} · {plural(openTasks.length, 'open task')} · {plural(projects.length, 'project')}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" size="sm" onClick={() => void newNote()}>
              <Plus size={14} /> New note
            </Button>
            <Button variant="subtle" size="sm" onClick={() => setQuickCaptureOpen(true)}>
              <Zap size={14} /> Capture
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Notes" value={notes.length} icon={StickyNote} accent="bg-accent/15 text-accent" />
          <Stat label="Open tasks" value={openTasks.length} icon={SquareCheckBig} accent="bg-warn/15 text-warn" />
          <Stat label="Completed" value={doneTasks.length} icon={CheckSquare} accent="bg-accent2/15 text-accent2" />
          <Stat label="Snippets" value={snippets.length} icon={Code2} accent="bg-accent/10 text-accent" />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <section className="overflow-hidden rounded-lg border border-line bg-panel">
            <header className="flex items-center justify-between border-b border-line px-3 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Recent</h2>
              <button
                onClick={() => setView('tasks')}
                className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"
              >
                All work <ArrowRight size={11} />
              </button>
            </header>
            {recent.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted">No documents yet.</div>
            ) : (
              recent.map((doc) => (
                <DocRow key={doc.path} doc={doc} onOpen={() => void openDoc(doc.path)} />
              ))
            )}
          </section>

          <section className="overflow-hidden rounded-lg border border-line bg-panel">
            <header className="flex items-center justify-between border-b border-line px-3 py-2">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <CalendarClock size={12} /> Due soon
              </h2>
              <button
                onClick={() => setView('tasks')}
                className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"
              >
                Board <ArrowRight size={11} />
              </button>
            </header>
            {dueSoon.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted">Nothing due. Nice.</div>
            ) : (
              dueSoon.map((task) => {
                const due = dueInfo(task.due)
                return (
                  <button
                    key={task.path}
                    onClick={() => void openDoc(task.path)}
                    className="flex w-full items-center gap-2.5 border-b border-line/50 px-3 py-2.5 text-left last:border-b-0 hover:bg-panel2"
                  >
                    <PriorityDot priority={task.priority} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{task.title}</span>
                    <span
                      className={
                        due?.tone === 'overdue'
                          ? 'shrink-0 text-[10px] font-medium text-danger'
                          : 'shrink-0 text-[10px] text-muted'
                      }
                    >
                      {due?.label}
                    </span>
                  </button>
                )
              })
            )}
          </section>
        </div>

        <section className="mt-4 overflow-hidden rounded-lg border border-line bg-panel">
          <header className="flex items-center justify-between border-b border-line px-3 py-2">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              <FolderKanban size={12} /> Projects
            </h2>
            <button
              onClick={() => void newTask()}
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg"
            >
              <Plus size={11} /> Task
            </button>
          </header>
          {projects.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted">
              Create a <code className="font-mono">project.md</code> inside a folder to see it here.
            </div>
          ) : (
            <div className="grid gap-2 p-2 sm:grid-cols-2">
              {projects.map((project) => (
                <button
                  key={project.path}
                  onClick={() => void openDoc(project.path)}
                  className="flex items-center gap-3 rounded-md border border-line/60 bg-panel px-3 py-3 text-left hover:border-accent/40 hover:bg-panel2"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent/10 text-accent">
                    <FolderKanban size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{project.title}</span>
                    <span className="mt-0.5 block text-[10px] text-muted">
                      {plural(projectTasks(project), 'task')}
                    </span>
                  </span>
                  <Badge>project</Badge>
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Button variant="subtle" size="sm" className="justify-start" onClick={() => void newSnippet()}>
            <Code2 size={14} /> New snippet
          </Button>
          <Button variant="subtle" size="sm" className="justify-start" onClick={() => void newTask()}>
            <CheckSquare size={14} /> New task
          </Button>
          <Button variant="subtle" size="sm" className="justify-start" onClick={() => setQuickCaptureOpen(true)}>
            <Sparkles size={14} /> Quick capture
          </Button>
        </div>

        <div className="mt-6 flex items-center justify-between text-[10px] text-muted">
          <span>Plain Markdown · works offline · no account</span>
          <span className="font-mono">Ctrl/Cmd + K to search</span>
        </div>
      </div>
    </div>
  )
}

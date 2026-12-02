import { CheckSquare, Plus } from 'lucide-react'
import { useState, type DragEvent, type ReactNode } from 'react'
import type { TaskStatus } from '@shared/types'
import { useStore } from '@/store'
import { Button, PriorityDot } from './ui'
import { dueInfo } from '@/lib/format'

const columns: { id: TaskStatus; label: string; dot: string; tint: string }[] = [
  { id: 'backlog', label: 'Backlog', dot: 'bg-muted', tint: 'text-muted' },
  { id: 'todo', label: 'To do', dot: 'bg-accent', tint: 'text-accent' },
  { id: 'in-progress', label: 'In progress', dot: 'bg-warn', tint: 'text-warn' },
  { id: 'done', label: 'Done', dot: 'bg-accent2', tint: 'text-accent2' }
]

export function TasksView(): ReactNode {
  const docs = useStore((state) => state.docs)
  const openDoc = useStore((state) => state.openDoc)
  const newTask = useStore((state) => state.newTask)
  const updateTaskStatus = useStore((state) => state.updateTaskStatus)
  const [filter, setFilter] = useState('all')
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<TaskStatus | null>(null)

  const allTasks = Object.values(docs).filter((doc) => doc.type === 'task')
  const projects = [...new Set(allTasks.map((task) => task.project).filter(Boolean))] as string[]
  const tasks = filter === 'all' ? allTasks : allTasks.filter((task) => task.project === filter)

  const drop = (event: DragEvent, status: TaskStatus): void => {
    event.preventDefault()
    const path = event.dataTransfer.getData('text/plain')
    setOver(null)
    setDragging(null)
    if (path) void updateTaskStatus(path, status)
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-5">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Tasks</h1>
          <p className="text-[11px] text-muted">
            {tasks.filter((task) => task.status !== 'done').length} open ·{' '}
            {tasks.filter((task) => task.status === 'done').length} done
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {projects.length > 0 ? (
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="h-8 rounded-md border border-line bg-panel px-2 text-xs text-fg/80 outline-none focus:border-accent"
            >
              <option value="all">All projects</option>
              {projects.map((project) => (
                <option key={project} value={project}>
                  {project}
                </option>
              ))}
            </select>
          ) : null}
          <Button variant="primary" size="sm" onClick={() => void newTask()}>
            <Plus size={14} /> New task
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
        {columns.map((column) => {
          const columnTasks = tasks.filter((task) => (task.status ?? 'todo') === column.id)
          return (
            <section
              key={column.id}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(column.id)
              }}
              onDragLeave={() => setOver((value) => (value === column.id ? null : value))}
              onDrop={(event) => drop(event, column.id)}
              className={
                over === column.id
                  ? 'flex min-w-[248px] flex-1 flex-col rounded-lg border border-accent/50 bg-panel'
                  : 'flex min-w-[248px] flex-1 flex-col rounded-lg border border-line bg-panel'
              }
            >
              <header className="flex items-center gap-2 border-b border-line px-3 py-2">
                <span className={`h-2 w-2 rounded-full ${column.dot}`} />
                <span className="text-xs font-semibold">{column.label}</span>
                <span className={`ml-auto rounded-full bg-panel2 px-1.5 text-[10px] tabular-nums ${column.tint}`}>
                  {columnTasks.length}
                </span>
              </header>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
                {columnTasks.length === 0 ? (
                  <div className="rounded-md border border-dashed border-line px-3 py-8 text-center text-[11px] text-muted">
                    Drop tasks here
                  </div>
                ) : (
                  columnTasks.map((task) => {
                    const due = dueInfo(task.due)
                    return (
                      <article
                        key={task.path}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData('text/plain', task.path)
                          event.dataTransfer.effectAllowed = 'move'
                          setDragging(task.path)
                        }}
                        onDragEnd={() => {
                          setDragging(null)
                          setOver(null)
                        }}
                        onClick={() => void openDoc(task.path)}
                        className={`cursor-grab rounded-md border bg-bg p-2.5 transition-colors hover:border-accent/40 active:cursor-grabbing ${
                          dragging === task.path ? 'border-accent opacity-50' : 'border-line'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <PriorityDot priority={task.priority} />
                          <h3
                            className={
                              task.status === 'done'
                                ? 'min-w-0 flex-1 text-[13px] leading-snug text-muted line-through'
                                : 'min-w-0 flex-1 text-[13px] leading-snug'
                            }
                          >
                            {task.title}
                          </h3>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                          {task.project ? (
                            <span className="rounded bg-panel2 px-1.5 py-0.5">{task.project}</span>
                          ) : null}
                          {task.priority ? (
                            <span className="capitalize">{task.priority}</span>
                          ) : null}
                          {due ? (
                            <span
                              className={
                                due.tone === 'overdue' ? 'ml-auto font-medium text-danger' : 'ml-auto'
                              }
                            >
                              {due.label}
                            </span>
                          ) : null}
                        </div>
                        {task.tags.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {task.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-[9px] text-accent/80">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </article>
                    )
                  })
                )}
              </div>
            </section>
          )
        })}
      </div>

      {allTasks.length === 0 ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-lg border border-line bg-panel px-6 py-5 text-center shadow-xl">
            <CheckSquare size={22} className="text-accent" />
            <p className="text-sm font-medium">No tasks yet</p>
            <p className="max-w-xs text-xs text-muted">
              Tasks are Markdown files with <code className="font-mono">type: task</code> in their
              frontmatter.
            </p>
            <Button variant="primary" size="sm" onClick={() => void newTask()}>
              <Plus size={14} /> Create the first task
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

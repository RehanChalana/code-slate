import { FileText, LayoutTemplate } from 'lucide-react'
import type { ReactNode } from 'react'
import { useStore } from '@/store'
import { Button, Modal } from './ui'

export function TemplateDialog(): ReactNode {
  const open = useStore((state) => state.templateDialogOpen)
  const setOpen = useStore((state) => state.setTemplateDialogOpen)
  const docs = useStore((state) => state.docs)
  const newNoteFromTemplate = useStore((state) => state.newNoteFromTemplate)
  const installStarterTemplates = useStore((state) => state.installStarterTemplates)

  const templates = Object.values(docs)
    .filter(
      (doc) =>
        doc.path.startsWith('Templates/') &&
        doc.type !== 'task' &&
        doc.type !== 'snippet'
    )
    .sort((a, b) => a.title.localeCompare(b.title))

  return (
    <Modal open={open} onClose={() => setOpen(false)} className="max-w-lg">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <LayoutTemplate size={16} className="text-accent" />
        <h2 className="flex-1 text-sm font-semibold">New note from template</h2>
      </div>

      <div className="px-4 py-4">
        {templates.length === 0 ? (
          <div className="rounded-md border border-line bg-panel2/40 px-4 py-6 text-center">
            <p className="text-sm text-fg/80">No templates yet.</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              Templates are ordinary Markdown files in <code className="font-mono">Templates/</code>.
              Add a few starter templates to get going.
            </p>
            <Button
              variant="primary"
              size="sm"
              className="mt-4"
              onClick={() => void installStarterTemplates()}
            >
              <LayoutTemplate size={13} /> Add starter templates
            </Button>
          </div>
        ) : (
          <div className="max-h-[55vh] space-y-1 overflow-y-auto">
            {templates.map((template) => (
              <button
                key={template.path}
                onClick={() => void newNoteFromTemplate(template.path)}
                className="flex w-full items-center gap-2.5 rounded-md border border-transparent px-3 py-2.5 text-left hover:border-line hover:bg-panel2"
              >
                <FileText size={14} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-fg/90">
                    {template.title}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-muted">
                    {template.path}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}

        <p className="mt-3 border-t border-line/60 pt-3 text-[10px] leading-relaxed text-muted">
          The new note is created in the selected folder with the template body. Edit templates in{' '}
          <code className="font-mono">Templates/</code> to reuse your own structure.
        </p>
      </div>
    </Modal>
  )
}

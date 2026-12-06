import { Code, Download, FileText, Loader2, Printer } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useStore } from '@/store'
import { buildExportHtml } from '@/lib/exportHtml'
import { Button, Modal } from './ui'

export function ExportDialog({
  open,
  onClose,
  content,
  notePath,
  title,
  onPrint
}: {
  open: boolean
  onClose: () => void
  content: string
  notePath: string
  title: string
  onPrint: () => void
}): ReactNode {
  const toast = useStore((state) => state.toast)
  const [busy, setBusy] = useState<'markdown' | 'html' | 'pdf' | null>(null)
  const suggestedName = title.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'note'

  const run = async (kind: 'markdown' | 'html' | 'pdf'): Promise<void> => {
    if (busy) return
    setBusy(kind)
    try {
      let saved: string | null = null
      if (kind === 'markdown') {
        saved = await window.api.exportMarkdown(content, suggestedName)
      } else {
        const html = await buildExportHtml(content, notePath, title)
        saved =
          kind === 'html'
            ? await window.api.exportHtml(html, suggestedName)
            : await window.api.exportPdf(html, suggestedName)
      }
      if (saved) {
        toast(`Exported to ${saved}`, 'success')
        onClose()
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not export this note', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="max-w-md">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Download size={16} className="text-accent" />
        <h2 className="flex-1 text-sm font-semibold">Export note</h2>
      </div>

      <div className="space-y-1 px-4 py-4">
        <button
          onClick={() => void run('markdown')}
          disabled={Boolean(busy)}
          className="flex w-full items-center gap-3 rounded-md border border-transparent px-3 py-2.5 text-left hover:border-line hover:bg-panel2 disabled:opacity-50"
        >
          <FileText size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-fg/90">Markdown (.md)</span>
            <span className="block text-[10px] text-muted">The raw note, including frontmatter.</span>
          </span>
          {busy === 'markdown' ? <Loader2 size={14} className="animate-spin text-accent" /> : null}
        </button>

        <button
          onClick={() => void run('html')}
          disabled={Boolean(busy)}
          className="flex w-full items-center gap-3 rounded-md border border-transparent px-3 py-2.5 text-left hover:border-line hover:bg-panel2 disabled:opacity-50"
        >
          <Code size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-fg/90">HTML (.html)</span>
            <span className="block text-[10px] text-muted">
              Standalone page; workspace images are embedded.
            </span>
          </span>
          {busy === 'html' ? <Loader2 size={14} className="animate-spin text-accent" /> : null}
        </button>

        <button
          onClick={() => void run('pdf')}
          disabled={Boolean(busy)}
          className="flex w-full items-center gap-3 rounded-md border border-transparent px-3 py-2.5 text-left hover:border-line hover:bg-panel2 disabled:opacity-50"
        >
          <Download size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-fg/90">PDF (.pdf)</span>
            <span className="block text-[10px] text-muted">
              Print-ready A4 PDF with embedded images.
            </span>
          </span>
          {busy === 'pdf' ? <Loader2 size={14} className="animate-spin text-accent" /> : null}
        </button>

        <button
          onClick={() => {
            onClose()
            onPrint()
          }}
          disabled={Boolean(busy)}
          className="flex w-full items-center gap-3 rounded-md border border-transparent px-3 py-2.5 text-left hover:border-line hover:bg-panel2 disabled:opacity-50"
        >
          <Printer size={16} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] text-fg/90">Print-friendly view</span>
            <span className="block text-[10px] text-muted">
              Open the reading view and send it to a printer.
            </span>
          </span>
        </button>

        <div className="flex justify-end pt-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  )
}

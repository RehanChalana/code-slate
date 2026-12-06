import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode
} from 'react'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EditorState } from '@codemirror/state'
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { useStore } from '@/store'

const IMAGE_RE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i

function relativeFromNote(notePath: string, assetPath: string): string {
  const dir = notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/')) : ''
  const depth = dir ? dir.split('/').filter(Boolean).length : 0
  return `${'../'.repeat(depth)}${assetPath}`
}

function insertDropText(view: EditorView, pos: number, text: string, block: boolean): void {
  const from = Math.min(pos, view.state.doc.length)
  const insert = block ? `\n${text}\n` : text
  view.dispatch({
    changes: { from, insert },
    selection: { anchor: from + insert.length }
  })
  view.focus()
}

function insertUrl(view: EditorView, pos: number, url: string): void {
  const withoutQuery = url.split(/[?#]/)[0] ?? ''
  const isImage = IMAGE_RE.test(withoutQuery)
  const label = isImage
    ? (withoutQuery.split('/').pop() || 'image').replace(/[()\[\]{}]/g, '')
    : url
  insertDropText(view, pos, isImage ? `![${label}](${url})` : `[${label}](${url})`, false)
}

export type FormatKind = 'bold' | 'italic' | 'code' | 'link' | 'heading' | 'checklist'

export interface CodeEditorHandle {
  format: (kind: FormatKind) => void
}

function wrapSelection(view: EditorView, before: string, after: string): void {
  const { from, to } = view.state.selection.main
  const selected = view.state.sliceDoc(from, to)
  const insert = `${before}${selected}${after}`
  view.dispatch({
    changes: { from, to, insert },
    selection: {
      anchor: from + before.length,
      head: from + before.length + selected.length
    }
  })
  view.focus()
}

function selectedLines(view: EditorView): { from: number; text: string }[] {
  const { from, to } = view.state.selection.main
  const first = view.state.doc.lineAt(from).number
  const last = view.state.doc.lineAt(to).number
  const lines: { from: number; text: string }[] = []
  for (let number = first; number <= last; number += 1) {
    const line = view.state.doc.line(number)
    lines.push({ from: line.from, text: line.text })
  }
  return lines
}

function toggleHeading(view: EditorView): void {
  const lines = selectedLines(view)
  const heading = /^(#{1,6})\s+/
  const remove = lines.every((line) => heading.test(line.text))
  const changes = lines.map((line) => {
    const match = heading.exec(line.text)
    if (remove && match) {
      return { from: line.from, to: line.from + match[0].length, insert: '' }
    }
    if (!remove && match) {
      return { from: line.from, to: line.from + match[0].length, insert: '## ' }
    }
    return { from: line.from, insert: remove ? '' : '## ' }
  })
  view.dispatch({ changes })
  view.focus()
}

function toggleChecklist(view: EditorView): void {
  const lines = selectedLines(view)
  const check = /^(\s*)- \[[ xX]\]\s+/
  const remove = lines.every((line) => check.test(line.text))
  const changes = lines.flatMap((line) => {
    const match = check.exec(line.text)
    if (remove) {
      return match ? [{ from: line.from, to: line.from + match[0].length, insert: '' }] : []
    }
    return match ? [] : [{ from: line.from, insert: '- [ ] ' }]
  })
  view.dispatch({ changes })
  view.focus()
}

function applyFormat(view: EditorView, kind: FormatKind): void {
  if (kind === 'heading') {
    toggleHeading(view)
    return
  }
  if (kind === 'checklist') {
    toggleChecklist(view)
    return
  }
  if (kind === 'link') {
    const { from, to } = view.state.selection.main
    const selected = view.state.sliceDoc(from, to)
    const label = selected || 'text'
    const insert = `[${label}](url)`
    const urlStart = from + 1 + label.length + 2
    view.dispatch({
      changes: { from, to, insert },
      selection: selected
        ? { anchor: urlStart, head: urlStart + 3 }
        : { anchor: from + 1, head: from + 1 + label.length }
    })
    view.focus()
    return
  }
  if (kind === 'bold') wrapSelection(view, '**', '**')
  else if (kind === 'italic') wrapSelection(view, '*', '*')
  else if (kind === 'code') wrapSelection(view, '`', '`')
}

async function importPastedImages(
  files: File[],
  view: EditorView,
  notePath: string
): Promise<void> {
  const parts: string[] = []
  for (const file of files) {
    try {
      const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
      const name =
        file.name && /\.[a-z0-9]+$/i.test(file.name) ? file.name : `pasted-image.${ext}`
      const imported = await window.api.importAttachmentBytes(name, await file.arrayBuffer())
      const relative = relativeFromNote(notePath, imported.path)
      const label = imported.name.replace(/\.[^.]+$/, '').replace(/[()\[\]{}]/g, '')
      parts.push(`![${label}](${relative})`)
    } catch (error) {
      useStore
        .getState()
        .toast(error instanceof Error ? error.message : 'Could not paste this image', 'error')
    }
  }
  if (parts.length > 0) {
    insertDropText(view, view.state.selection.main.head, parts.join('\n\n'), true)
  }
}

async function importDroppedFiles(
  files: File[],
  view: EditorView,
  pos: number,
  notePath: string,
  fallbackUrl: string,
  hasUrl: boolean
): Promise<void> {
  const parts: string[] = []
  for (const file of files) {
    let source = ''
    try {
      source = window.api.getPathForFile(file)
    } catch {
      source = ''
    }
    if (!source) continue
    try {
      const imported = await window.api.importAttachment(source)
      const relative = relativeFromNote(notePath, imported.path)
      const label = imported.name.replace(/\.[^.]+$/, '').replace(/[()\[\]{}]/g, '')
      parts.push(
        IMAGE_RE.test(imported.name)
          ? `![${label}](${relative})`
          : `[${label}](${relative})`
      )
    } catch (error) {
      useStore
        .getState()
        .toast(error instanceof Error ? error.message : 'Could not attach this file', 'error')
    }
  }
  if (parts.length > 0) {
    insertDropText(view, pos, parts.join('\n\n'), true)
  } else if (hasUrl) {
    insertUrl(view, pos, fallbackUrl)
  }
}

const slateTheme = EditorView.theme(
  {
    '&': {
      color: 'var(--cs-fg)',
      backgroundColor: 'transparent',
      height: '100%'
    },
    '.cm-content': {
      caretColor: 'var(--cs-accent)',
      fontSize: 'var(--cs-editor-font-size, 13px)'
    },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--cs-accent)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'var(--cs-selection)'
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      color: '#46536a',
      border: 'none',
      fontSize: 'var(--cs-editor-font-size, 13px)'
    },
    '.cm-activeLine': { backgroundColor: 'transparent' },
    '.cm-activeLineGutter': { backgroundColor: 'transparent' }
  },
  { dark: true }
)

const slateHighlight = HighlightStyle.define([
  { tag: tags.heading, color: '#7aa2f7', fontWeight: '600' },
  { tag: tags.strong, color: '#e0af68', fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: [tags.link, tags.url], color: '#7dcfff', textDecoration: 'underline' },
  { tag: [tags.monospace], color: '#9ece6a' },
  { tag: [tags.keyword], color: '#bb9af7' },
  { tag: [tags.string], color: '#9ece6a' },
  { tag: [tags.comment], color: '#565f89', fontStyle: 'italic' },
  { tag: [tags.number], color: '#ff9e64' },
  { tag: [tags.bool], color: '#ff9e64' },
  { tag: [tags.typeName, tags.className], color: '#2ac3de' },
  { tag: [tags.function(tags.variableName)], color: '#7aa2f7' },
  { tag: [tags.propertyName], color: '#73daca' },
  { tag: [tags.punctuation], color: '#89ddff' }
])

interface Props {
  docKey: string
  value: string
  onChange: (value: string) => void
  onSave: () => void
}

export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(
  { docKey, value, onChange, onSave },
  ref
): ReactNode {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const changeRef = useRef(onChange)
  const saveRef = useRef(onSave)
  const format = (kind: FormatKind): void => {
    const instance = view.current
    if (instance) applyFormat(instance, kind)
  }
  const formatRef = useRef(format)
  changeRef.current = onChange
  saveRef.current = onSave
  formatRef.current = format

  useImperativeHandle(
    ref,
    () => ({
      format: (kind) => formatRef.current(kind)
    }),
    []
  )

  useEffect(() => {
    if (!host.current) return
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        EditorState.allowMultipleSelections.of(true),
        highlightActiveLine(),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        syntaxHighlighting(slateHighlight),
        slateTheme,
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          dragover: (event, currentView) => {
            const transfer = event.dataTransfer
            if (!transfer) return false
            if (
              transfer.types.includes('Files') ||
              transfer.types.includes('text/uri-list')
            ) {
              event.preventDefault()
              currentView.dom.classList.add('drop-target')
              return true
            }
            return false
          },
          dragleave: (_event, currentView) => {
            currentView.dom.classList.remove('drop-target')
            return false
          },
          drop: (event, currentView) => {
            currentView.dom.classList.remove('drop-target')
            const transfer = event.dataTransfer
            if (!transfer) return false
            const files = Array.from(transfer.files)
            const firstUri =
              transfer
                .getData('text/uri-list')
                .split(/\r?\n/)
                .map((line) => line.trim())
                .find((line) => line && !line.startsWith('#')) ?? ''
            const plain = transfer.getData('text/plain').trim()
            const url = (firstUri || plain).trim()
            const hasUrl = /^https?:\/\/\S+$/i.test(url)
            if (files.length === 0 && !hasUrl) return false

            event.preventDefault()
            const pos =
              currentView.posAtCoords({ x: event.clientX, y: event.clientY }) ??
              currentView.state.selection.main.head
            if (files.length > 0) {
              void importDroppedFiles(files, currentView, pos, docKey, url, hasUrl)
            } else if (hasUrl) {
              insertUrl(currentView, pos, url)
            }
            return true
          },
          paste: (event, currentView) => {
            const items = Array.from(event.clipboardData?.items ?? [])
            const images = items
              .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
              .map((item) => item.getAsFile())
              .filter((file): file is File => Boolean(file))
            if (images.length === 0) return false
            event.preventDefault()
            void importPastedImages(images, currentView, docKey)
            return true
          }
        }),
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              saveRef.current()
              return true
            }
          },
          { key: 'Mod-b', run: () => (formatRef.current('bold'), true) },
          { key: 'Mod-i', run: () => (formatRef.current('italic'), true) },
          { key: 'Mod-e', run: () => (formatRef.current('code'), true) },
          { key: 'Mod-Shift-k', run: () => (formatRef.current('link'), true) },
          { key: 'Mod-Shift-h', run: () => (formatRef.current('heading'), true) },
          { key: 'Mod-Shift-l', run: () => (formatRef.current('checklist'), true) },
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeRef.current(update.state.doc.toString())
        })
      ]
    })
    const instance = new EditorView({ state, parent: host.current })
    view.current = instance
    instance.focus()
    return () => {
      instance.destroy()
      view.current = null
    }
    // Recreate the editor when the document changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey])

  useEffect(() => {
    const instance = view.current
    if (!instance) return
    const current = instance.state.doc.toString()
    if (value !== current) {
      instance.dispatch({ changes: { from: 0, to: current.length, insert: value } })
    }
  }, [value])

  return <div ref={host} className="h-full overflow-hidden" />
})

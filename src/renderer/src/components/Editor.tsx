import { useEffect, useRef, type ReactNode } from 'react'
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

const slateTheme = EditorView.theme(
  {
    '&': {
      color: 'var(--cs-fg)',
      backgroundColor: 'transparent',
      height: '100%'
    },
    '.cm-content': { caretColor: 'var(--cs-accent)' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--cs-accent)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'var(--cs-selection)'
    },
    '.cm-gutters': {
      backgroundColor: 'transparent',
      color: '#46536a',
      border: 'none'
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

export function CodeEditor({ docKey, value, onChange, onSave }: Props): ReactNode {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const changeRef = useRef(onChange)
  const saveRef = useRef(onSave)
  changeRef.current = onChange
  saveRef.current = onSave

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
        keymap.of([
          {
            key: 'Mod-s',
            run: () => {
              saveRef.current()
              return true
            }
          },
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
}

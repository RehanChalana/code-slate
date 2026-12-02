import { describe, expect, it } from 'vitest'
import { parseFrontmatter } from '../../src/renderer/src/lib/frontmatter'

describe('parseFrontmatter', () => {
  it('splits simple frontmatter from the Markdown body', () => {
    const parsed = parseFrontmatter('---\ntype: note\ntitle: "Note 1"\ntags: []\n---\n\n# Untitled\n')
    expect(parsed.fields).toEqual([
      { key: 'type', value: 'note' },
      { key: 'title', value: 'Note 1' },
      { key: 'tags', value: [] }
    ])
    expect(parsed.body.trim()).toBe('# Untitled')
  })

  it('parses block lists and inline lists', () => {
    const parsed = parseFrontmatter(
      '---\ntags:\n  - meta\n  - getting-started\nlinks: [a, b, c]\n---\nBody\n'
    )
    expect(parsed.fields).toEqual([
      { key: 'tags', value: ['meta', 'getting-started'] },
      { key: 'links', value: ['a', 'b', 'c'] }
    ])
    expect(parsed.body).toBe('Body\n')
  })

  it('leaves documents without frontmatter untouched', () => {
    const parsed = parseFrontmatter('# Just a note\n\n---\n\nAfter a rule.\n')
    expect(parsed.fields).toEqual([])
    expect(parsed.body).toBe('# Just a note\n\n---\n\nAfter a rule.\n')
  })
})

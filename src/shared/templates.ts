export interface StarterTemplate {
  path: string
  title: string
  content: string
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    path: 'Templates/Meeting notes.md',
    title: 'Meeting notes',
    content: `---
type: note
title: Meeting notes
tags:
  - meeting
---

# Meeting notes — {{date}}

**Attendees:**

## Agenda

- 

## Notes

## Actions

- [ ] 
`
  },
  {
    path: 'Templates/Daily note.md',
    title: 'Daily note',
    content: `---
type: note
title: Daily note
tags:
  - daily
---

# {{date}}

## Focus

- [ ] 

## Notes

## Done
`
  },
  {
    path: 'Templates/Project brief.md',
    title: 'Project brief',
    content: `---
type: note
title: Project brief
tags:
  - project
---

# Project brief — {{title}}

## Goal

## Scope

## Milestones

- [ ] 
`
  },
  {
    path: 'Templates/Task.md',
    title: 'Task',
    content: `---
type: task
title: Task
status: todo
priority: medium
tags: []
---

# {{title}}

## Checklist

- [ ] 
`
  }
]

export const DAILY_NOTE_FALLBACK = `---
type: note
title: "{{date}}"
tags:
  - daily
---

# {{date}}

## Focus

- [ ] 

## Notes

## Done
`

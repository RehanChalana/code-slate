import type { CodeSlateAPI } from '../shared/types'

declare global {
  interface Window {
    api: CodeSlateAPI
  }
}

export {}

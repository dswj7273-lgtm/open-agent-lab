import { createContext, useContext } from 'react'
import type { Profile, Roadmap } from './types'

export type Theme = 'light' | 'dark'
export type Workspace = {
  profile: Profile
  theme: Theme
  toggleTheme: () => void
  roadmaps: Roadmap[]
  roadmapId: string
  selectRoadmap: (id: string) => void
  refreshRoadmaps: () => void
  notify: (message: string, error?: boolean) => void
  logout: () => Promise<void>
}

export const WorkspaceContext = createContext<Workspace | null>(null)

export function useWorkspace() {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('Workspace provider is missing')
  return context
}

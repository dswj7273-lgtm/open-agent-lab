export type Role = 'ADMIN' | 'LEARNER'
export type Profile = { id: number; displayName: string; username: string; role: Role; createdOn: string }
export type Difficulty = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED'
export type Progress = 'NEW' | 'IN_PROGRESS' | 'COMPLETED'
export type Roadmap = { id: string; title: string; description: string; audience: string; position: number; published: boolean }
export type Lesson = {
  id: string; title: string; summary: string; difficulty: Difficulty; minutes: number; tags: string[]
  status: Progress; updatedAt?: string; bookmarked: boolean; stageTitle?: string; chapterTitle?: string; note?: string
}
export type Location = { roadmapId: string; roadmapTitle: string; stageTitle: string; chapterTitle: string }
export type LessonDetails = Lesson & {
  markdown: string; locations: Location[]; relations: { id: string; title: string; kind: 'PREREQUISITE' | 'RELATED' }[]
}
export type Stage = { id: string; roadmapId: string; title: string; description: string; position: number }
export type Chapter = { id: string; stageId: string; title: string; position: number }
export type RoadmapTree = { roadmap: Roadmap; stages: (Stage & { chapters: (Chapter & { lessons: Lesson[] })[] })[] }
export type TaskKind = 'READ' | 'CODE' | 'REVIEW'
export type StudyTask = { id: string; planId: string; day: number; title: string; kind: TaskKind; minutes: number; instructions: string; position: number; knowledgeIds: string[] }
export type Task = StudyTask & { completed: boolean }
export type StudyPlan = { id: string; title: string; description: string; week: number; roadmapId: string; published: boolean }
export type Plan = StudyPlan & { tasks: Task[] }
export type Schedule = { today: string; currentDay: number; currentWeek: number; plans: Plan[] }
export type Activity = { day: string; minutes: number }
export type Stats = { today: string; totalMinutes: number; streak: number; activity: Activity[] }
export type Project = { id: string; title: string; summary: string; difficulty: Difficulty }
export type ProjectDetails = Project & { markdown: string }
export type DashboardData = Stats & {
  completed: number; total: number; next: Lesson | null; recent: Lesson[]; todayTasks: Task[]
  currentWeek: number; currentDay: number; project: Project | null; dueReview: number
}
export type Mastery = 'WRONG' | 'FUZZY' | 'LEARNED' | 'FLUENT'
export type Question = { id: string; title: string; category: string; difficulty: Difficulty; mastery?: Mastery; reviewOn?: string }
export type Answer = { answer: string; shortAnswer: string; knowledgeIds: string[] }
export type Article = {
  metadata: Pick<Lesson, 'id' | 'title' | 'summary' | 'difficulty' | 'minutes' | 'tags'> & {
    published: boolean
    placements: { chapterId: string; position: number }[]
    relations: { relatedId: string; kind: 'PREREQUISITE' | 'RELATED' }[]
  }
  markdown: string
}
export type AdminContent = {
  roadmaps: Roadmap[]; stages: Stage[]; chapters: Chapter[]; plans: StudyPlan[]; tasks: StudyTask[]
  knowledge: (Article['metadata'] & { updatedAt: string })[]
}
export type Revision = { id: number; title: string; markdown: string; createdAt: string }
export type PackageIndex = {
  installed: { id: string; name: string; version: string; edition: string; description: string; installedAt: string }[]
  history: { id: number; packageId?: string; version?: string; status: string; message: string; createdAt: string }[]
}
export type PythonRunResult = {
  exitCode: number
  stdout: string
  stderr: string
  durationMs: number
  timedOut: boolean
  truncated: boolean
  pythonVersion?: string
}
export type PythonRunnerStatus = {
  available: boolean
  version: string
  timeoutSeconds: number
}

export const difficultyLabels: Record<Difficulty, string> = { BASIC: '入门', INTERMEDIATE: '进阶', ADVANCED: '高级' }
export const taskLabels: Record<TaskKind, string> = { READ: '知识学习', CODE: '代码实战', REVIEW: '复习巩固' }
export const progressLabels: Record<Progress, string> = { NEW: '未开始', IN_PROGRESS: '学习中', COMPLETED: '已完成' }
export const masteryLabels: Record<Mastery, string> = { WRONG: '错题', FUZZY: '模糊', LEARNED: '基本掌握', FLUENT: '熟练' }

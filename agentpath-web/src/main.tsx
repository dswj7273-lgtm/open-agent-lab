import { ArrowRight, CircleAlert, CircleCheck, Eye, EyeOff, Moon, Sun } from 'lucide-react'
import { lazy, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { ApiError, api, errorMessage, post, useResource } from './api'
import { HeroArt } from './components/hero-art'
import { Brand, Empty, ErrorState, Loading } from './components/ui'
import { WorkspaceContext, type Theme } from './context'
import { Dashboard } from './dashboard'
import { Settings, Shell } from './shell'
import type { Profile, Roadmap } from './types'
import './styles.css'

const RoadmapPage = lazy(() => import('./learning').then(module => ({ default: module.RoadmapPage })))
const StudyPage = lazy(() => import('./learning').then(module => ({ default: module.StudyPage })))
const KnowledgePage = lazy(() => import('./learning').then(module => ({ default: module.KnowledgePage })))
const LessonPage = lazy(() => import('./learning').then(module => ({ default: module.LessonPage })))
const Projects = lazy(() => import('./practice').then(module => ({ default: module.Projects })))
const ProjectPage = lazy(() => import('./practice').then(module => ({ default: module.ProjectPage })))
const Interview = lazy(() => import('./practice').then(module => ({ default: module.Interview })))
const Statistics = lazy(() => import('./practice').then(module => ({ default: module.Statistics })))
const PlaygroundPage = lazy(() => import('./playground').then(module => ({ default: module.PlaygroundPage })))
const AdminPage = lazy(() => import('./admin').then(module => ({ default: module.AdminPage })))
const ResourcePage = lazy(() => import('./admin').then(module => ({ default: module.ResourcePage })))

type SetupStatus = { initialized: boolean; setupTokenRequired: boolean }

function App() {
  const [profile, setProfile] = useState<Profile | null>()
  const [authError, setAuthError] = useState('')
  const [revision, setRevision] = useState(0)
  const [theme, setTheme] = useState<Theme>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const [selected, setSelected] = useState(() => localStorage.getItem('oal-roadmap') || '')
  const [toast, setToast] = useState<{ message: string; error: boolean }>()
  const timeout = useRef(0)
  const roadmaps = useResource<Roadmap[]>(profile ? '/roadmaps' : null)
  const currentRoadmap = roadmaps.data?.find(item => item.id === selected)?.id || roadmaps.data?.[0]?.id || ''

  useEffect(() => {
    const abort = new AbortController()
    api<Profile>('/auth/me', { signal: abort.signal }).then(
      identity => { if (!abort.signal.aborted) setProfile(identity) },
      error => {
        if (abort.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) setProfile(null)
        else setAuthError(errorMessage(error))
      },
    )
    return () => abort.abort()
  }, [revision])

  useEffect(() => {
    function ended() { setProfile(null) }
    window.addEventListener('oal-session-expired', ended)
    return () => window.removeEventListener('oal-session-expired', ended)
  }, [])

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light'
    document.documentElement.dataset.theme = next
    localStorage.setItem('oal-theme', next)
    setTheme(next)
  }

  const notify = useCallback((message: string, error = false) => {
    setToast({ message, error })
    window.clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setToast(undefined), 4000)
  }, [])

  async function logout() {
    await api('/auth/logout', { method: 'POST' })
    setProfile(null)
    window.history.replaceState(null, '', '/')
  }

  if (authError) return <div className="session-loading"><Brand /><ErrorState message={authError} retry={() => { setAuthError(''); setRevision(current => current + 1) }} /></div>
  if (profile === undefined) return <div className="session-loading"><Brand /><Loading /></div>
  if (!profile) return <AuthScreen theme={theme} toggleTheme={toggleTheme} enter={setProfile} />

  function selectRoadmap(id: string) {
    setSelected(id)
    localStorage.setItem('oal-roadmap', id)
  }

  function admin(content: ReactNode) {
    return profile?.role === 'ADMIN' ? content : <div className="page"><ErrorState message="当前账号没有操作权限" /></div>
  }

  return <WorkspaceContext.Provider value={{
    profile, theme, toggleTheme, notify, logout, roadmapId: currentRoadmap, roadmaps: roadmaps.data || [],
    selectRoadmap, refreshRoadmaps: roadmaps.refresh,
  }}>
    <BrowserRouter>
      <ScrollToPage />
      {roadmaps.error && <div className="route-error"><ErrorState message={roadmaps.error} retry={roadmaps.refresh} /></div>}
      <Routes>
        <Route element={<Shell loadingRoutes={!roadmaps.data && !roadmaps.error} />}>
          <Route index element={<Dashboard />} />
          <Route path="roadmap" element={<RoadmapPage />} />
          <Route path="study" element={<StudyPage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="knowledge/:id" element={<LessonPage />} />
          <Route path="playground" element={<PlaygroundPage />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectPage />} />
          <Route path="interview" element={<Interview />} />
          <Route path="notes" element={<KnowledgePage key="notes" mode="notes" />} />
          <Route path="bookmarks" element={<KnowledgePage key="bookmarks" mode="bookmarks" />} />
          <Route path="stats" element={<Statistics />} />
          <Route path="manage/content" element={admin(<AdminPage />)} />
          <Route path="manage/resources" element={admin(<ResourcePage />)} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<div className="page"><Empty title="找不到此页面" action={<Link className="text-link" to="/">回到学习工作台 <ArrowRight size={15} /></Link>} /></div>} />
        </Route>
      </Routes>
    </BrowserRouter>
    {toast && <div className={'toast' + (toast.error ? ' toast-error' : '')} role={toast.error ? 'alert' : 'status'}>
      {toast.error ? <CircleAlert size={19} /> : <CircleCheck size={19} />}{toast.message}
    </div>}
  </WorkspaceContext.Provider>
}

function ScrollToPage() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])
  return null
}

function AuthScreen({ theme, toggleTheme, enter }: { theme: Theme; toggleTheme: () => void; enter: (user: Profile) => void }) {
  const state = useResource<SetupStatus>('/auth/status')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [setupToken, setSetupToken] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState('')
  const setup = state.data ? !state.data.initialized : false

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFailed('')
    try {
      const account = setup ? { username: username.trim(), displayName: displayName.trim(), password, setupToken }
        : { username: username.trim(), password }
      enter(await api<Profile>(setup ? '/auth/setup' : '/auth/login', post(account)))
    } catch (error) {
      setFailed(errorMessage(error))
      if (setup && error instanceof ApiError && error.status === 409) state.refresh()
    } finally { setBusy(false) }
  }

  return <main className="auth-screen">
    <section className="auth-pane">
      <div className="auth-bar"><Brand /><button className="icon-button" aria-label="切换主题" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={21} /> : <Moon size={20} />}</button></div>
      <div className="auth-form-wrap">
        {state.error ? <ErrorState message={state.error} retry={state.refresh} /> : !state.data ? <Loading /> : <>
          <h1>{setup ? '创建管理员账户' : '登录学习工作台'}</h1>
          <p>{setup ? '完成初始化，开始你的 Agent 全栈学习路线。' : '继续你的 Agent 全栈学习与实战。'}</p>
          <form className="stacked-form" onSubmit={submit}>
            {setup && <label className="form-label">显示名称<input className="field" autoComplete="name" required maxLength={60} value={displayName} onChange={event => setDisplayName(event.target.value)} /></label>}
            <label className="form-label">用户名<input className="field" autoComplete="username" required pattern={setup ? '[a-z0-9][a-z0-9_\\-]{2,39}' : undefined} maxLength={40}
              placeholder={setup ? '至少 3 个小写字母或数字' : '输入用户名'} value={username} onChange={event => setUsername(event.target.value)} /></label>
            <label className="form-label">密码<span className="password-field"><input className="field" type={showPassword ? 'text' : 'password'} autoComplete={setup ? 'new-password' : 'current-password'}
              required minLength={setup ? 10 : undefined} maxLength={72} placeholder={setup ? '至少 10 个字符' : '输入密码'} value={password} onChange={event => setPassword(event.target.value)} />
              <button type="button" className="icon-button" aria-label={showPassword ? '隐藏密码' : '显示密码'} onClick={() => setShowPassword(current => !current)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            {setup && state.data.setupTokenRequired && <label className="form-label">初始化令牌<input className="field" type="password" required maxLength={256} value={setupToken} onChange={event => setSetupToken(event.target.value)} /></label>}
            {failed && <ErrorState message={failed} />}
            <button className="button primary" disabled={busy}>{busy ? '请稍候…' : setup ? '创建并开始学习' : '登录'} <ArrowRight size={17} /></button>
          </form>
        </>}
      </div>
      <span className="auth-footer">面向后端开发者的开源 Python Agent 学习与实战平台</span>
    </section>
    <section className="auth-hero" aria-label="From Backend Developer to Agent Engineer">
      <div className="auth-statement"><h2>From Backend Developer<br /><em>to Agent Engineer.</em></h2></div>
      <HeroArt />
      <div className="auth-subjects"><span>Python</span><span>RAG</span><span>LangGraph</span><span>MCP</span></div>
    </section>
  </main>
}

createRoot(document.getElementById('root')!).render(<App />)

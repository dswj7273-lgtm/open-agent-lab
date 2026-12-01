import {
  ArrowRight, BookOpen, Bookmark, CalendarDays, ChartNoAxesColumnIncreasing, ChevronDown, ChevronRight,
  CircleHelp, FolderKanban, LayoutDashboard, LogOut, Map, Menu, Moon, NotebookPen, PackageOpen,
  PanelLeftClose, PanelLeftOpen, Search, Settings2, SquarePen, Sun, Terminal, X,
} from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useResource } from './api'
import { useWorkspace } from './context'
import { Brand, Empty, ErrorState, Loading } from './components/ui'
import type { Lesson } from './types'

const learning = [
  { to: '/', label: '学习工作台', icon: LayoutDashboard },
  { to: '/roadmap', label: '学习路线', icon: Map },
  { to: '/study', label: '每日学习', icon: CalendarDays },
  { to: '/knowledge', label: '知识点库', icon: BookOpen },
]
const practice = [
  { to: '/playground', label: 'Python 实验室', icon: Terminal },
  { to: '/projects', label: '项目实战', icon: FolderKanban },
  { to: '/interview', label: '面试题库', icon: CircleHelp },
]
const personal = [
  { to: '/notes', label: '学习笔记', icon: NotebookPen },
  { to: '/bookmarks', label: '我的收藏', icon: Bookmark },
  { to: '/stats', label: '学习统计', icon: ChartNoAxesColumnIncreasing },
]
const manage = [
  { to: '/manage/content', label: '内容管理', icon: SquarePen },
  { to: '/manage/resources', label: '资源管理', icon: PackageOpen },
]
const settings = { to: '/settings', label: '系统设置', icon: Settings2 }
type NavItem = typeof settings

export function Shell({ loadingRoutes }: { loadingRoutes: boolean }) {
  const { profile, theme, toggleTheme, roadmaps, roadmapId, selectRoadmap } = useWorkspace()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('oal-sidebar') === 'collapsed')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const location = useLocation()
  const section = [...learning, ...practice, ...personal, ...manage, settings].find(item =>
    item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
  )
  const shortcut = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ K' : 'Ctrl K'

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false)
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])

  function sidebar() {
    setCollapsed(current => {
      localStorage.setItem('oal-sidebar', current ? 'expanded' : 'collapsed')
      return !current
    })
  }

  return <div className={'workspace' + (collapsed ? ' sidebar-collapsed' : '')}>
    <header className="topbar">
      <div className="top-brand">
        <button className="icon-button mobile-menu" aria-label="打开导航" aria-controls="workspace-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Menu size={21} /></button>
        <Link to="/" aria-label="open-agent-lab 首页"><Brand /></Link>
        <button className="icon-button desktop-sidebar-button" onClick={sidebar} aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'}>
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>
      <div className="top-content">
        <div className="crumb"><span>工作空间</span><ChevronRight size={13} /><strong>{section?.label || '学习平台'}</strong></div>
        <div className="top-actions">
          <button className="search-trigger" onClick={() => setSearching(true)} title="搜索知识点"><Search size={17} /><span>搜索知识点…</span><kbd>{shortcut}</kbd></button>
          <span className="top-separator" />
          <button className="icon-button theme-button" onClick={toggleTheme} aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={19} />}
          </button>
          <Link to="/settings" className="avatar" aria-label="账户设置" title={profile.displayName}>{profile.displayName.slice(0, 1).toUpperCase()}</Link>
        </div>
      </div>
    </header>
    {mobileOpen && <button className="nav-overlay" aria-label="关闭导航" onClick={() => setMobileOpen(false)} />}
    <aside id="workspace-navigation" className={'sidebar' + (mobileOpen ? ' mobile-open' : '')} aria-label="主导航">
      <div className="sidebar-inner">
        <div className="route-control">
          <span className="route-symbol"><Map size={17} /></span>
          <div className="route-text"><span>当前学习路线</span><strong>{roadmaps.find(roadmap => roadmap.id === roadmapId)?.title || '学习路线'}</strong></div>
          <ChevronDown size={14} className="route-chevron" aria-hidden />
          <select value={roadmapId} onChange={event => selectRoadmap(event.target.value)} aria-label="切换学习路线">
            {!roadmaps.length && <option value="">学习路线</option>}
            {roadmaps.map(roadmap => <option key={roadmap.id} value={roadmap.id}>{roadmap.title}</option>)}
          </select>
        </div>
        <nav>
          <NavGroup title="学习中心" items={learning} close={() => setMobileOpen(false)} />
          <NavGroup title="实战中心" items={practice} close={() => setMobileOpen(false)} />
          <NavGroup title="个人中心" items={personal} close={() => setMobileOpen(false)} />
          {profile.role === 'ADMIN' && <NavGroup title="平台管理" items={manage} close={() => setMobileOpen(false)} />}
        </nav>
        <div className="sidebar-footer"><NavItemLink item={settings} close={() => setMobileOpen(false)} /></div>
      </div>
    </aside>
    <main className="main-area" id="main-content"><Suspense fallback={<Loading />}>{loadingRoutes ? <Loading /> : <Outlet />}</Suspense></main>
    {searching && <SearchDialog close={() => setSearching(false)} shortcut={shortcut} />}
  </div>
}

function NavGroup({ title, items, close }: { title: string; items: NavItem[]; close: () => void }) {
  return <section className="nav-group" aria-label={title}><p>{title}</p>{items.map(item => <NavItemLink key={item.to} item={item} close={close} />)}</section>
}

function NavItemLink({ item, close }: { item: NavItem; close: () => void }) {
  const Icon = item.icon
  return <NavLink to={item.to} end={item.to === '/'} className="nav-link" title={item.label} onClick={close}>
    <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
  </NavLink>
}

function SearchDialog({ close, shortcut }: { close: () => void; shortcut: string }) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const result = useResource<Lesson[]>('/knowledge?q=' + encodeURIComponent(search))
  useEffect(() => { dialog.current?.showModal() }, [])
  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(query.trim()), 160)
    return () => window.clearTimeout(timeout)
  }, [query])
  function choose(path: string) {
    navigate(path)
    close()
  }
  return <dialog ref={dialog} className="search-dialog" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <form className="dialog-search" onSubmit={event => { event.preventDefault(); choose('/knowledge?q=' + encodeURIComponent(query.trim())) }}>
      <Search size={21} /><input aria-label="搜索知识点" autoFocus value={query} maxLength={120} onChange={event => setQuery(event.target.value)} placeholder="搜索标题、标签和正文…" />
      <button type="button" className="icon-button" onClick={close} aria-label="关闭搜索"><X size={19} /></button>
    </form>
    <div className="search-results">
      <p>{search ? '匹配的知识点' : '浏览知识点'}</p>
      {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !result.data ? <Loading />
        : result.data.length ? result.data.slice(0, 6).map(item => <button key={item.id} onClick={() => choose('/knowledge/' + item.id)}><BookOpen size={17} /><span>{item.title}</span><ArrowRight size={16} /></button>)
        : <Empty title="没有匹配的知识点" />}
    </div>
    <footer><span><kbd>Enter</kbd> 查看全部结果</span><span><kbd>{shortcut}</kbd> 打开搜索</span></footer>
  </dialog>
}

export function Settings() {
  const { profile, theme, toggleTheme, logout, notify } = useWorkspace()
  const [busy, setBusy] = useState(false)

  async function handleLogout() {
    setBusy(true)
    try { await logout() } catch { notify('退出失败，请重试。', true); setBusy(false) }
  }

  return <div className="page"><header className="page-title"><div><h1>系统设置</h1><p>管理当前会话和界面偏好。</p></div></header>
    <section className="panel settings-panel">
      <div className="setting-row"><div><h2>当前账户</h2><p>{profile.displayName} · @{profile.username} · {profile.role === 'ADMIN' ? '管理员' : '学习者'}</p></div>
        <button className="button secondary" onClick={handleLogout} disabled={busy}><LogOut size={17} /> 退出登录</button></div>
      <div className="setting-row"><div><h2>界面主题</h2><p>当前使用{theme === 'dark' ? '深色' : '浅色'}模式</p></div>
        <button className="button secondary" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />} 切换主题</button></div>
      {profile.role === 'ADMIN' && <div className="setting-row"><div><h2>学习资源</h2><p>查看已安装版本、导入历史及导出选项。</p></div>
        <Link className="button secondary" to="/manage/resources"><PackageOpen size={17} /> 资源管理</Link></div>}
    </section>
  </div>
}

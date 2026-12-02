import {
  ArrowDownToLine, ArrowLeft, ArrowRight, BookOpen, Bookmark, CalendarDays, ChevronRight, CircleCheck,
  Clock3, CodeXml, FolderOpen, ListTree, Map as MapIcon, NotebookPen, PanelRightClose, PanelRightOpen, Search,
  SlidersHorizontal, Terminal,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { api, errorMessage, put, saveFile, useResource } from './api'
import { Markdown } from './components/markdown'
import { Empty, ErrorState, formatDate, Loading, PageTitle, PanelTitle } from './components/ui'
import { useWorkspace } from './context'
import { DifficultyChip, LessonStatus, TaskRow } from './dashboard'
import { LessonCodePanel } from './playground'
import type { Lesson, LessonDetails, Progress, RoadmapTree, Schedule } from './types'

export function RoadmapPage() {
  const { roadmapId, roadmaps, selectRoadmap } = useWorkspace()
  const result = useResource<RoadmapTree>(roadmapId ? '/roadmaps/' + roadmapId : null)
  return <div className="page">
    <PageTitle title="学习路线" description="按阶段和章节展开学习，查看前置知识与完成进度。"
      action={roadmaps.length > 1 && <select className="field select-field" aria-label="选择路线" value={roadmapId} onChange={event => selectRoadmap(event.target.value)}>{roadmaps.map(route => <option value={route.id} key={route.id}>{route.title}</option>)}</select>} />
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !roadmapId ? <Empty title="暂无已发布的学习路线" /> : !result.data ? <Loading /> :
      <RoadmapContent key={roadmapId} tree={result.data} />}
  </div>
}

function RoadmapContent({ tree }: { tree: RoadmapTree }) {
  const lessons = new Map(tree.stages.flatMap(stage => stage.chapters.flatMap(chapter => chapter.lessons)).map(item => [item.id, item]))
  const completed = [...lessons.values()].filter(item => item.status === 'COMPLETED').length
  const percent = lessons.size ? Math.round(completed * 100 / lessons.size) : 0
  const [expanded, setExpanded] = useState(() => new Set(tree.stages.length ? [tree.stages[0].id] : []))

  return <>
    <section className="panel roadmap-banner">
      <span className="icon-tile violet"><MapIcon size={25} /></span><div><span className="chip violet">{tree.roadmap.audience}</span>
        <h2>{tree.roadmap.title}</h2><p>{tree.roadmap.description}</p></div>
      <div className="roadmap-overall"><strong>{percent}%</strong><span>已完成 {completed} / {lessons.size} 个知识点</span>
        <div className="metric-progress"><span style={{ width: percent + '%' }} /></div></div>
    </section>
    <div className="roadmap-list">{tree.stages.map((stage, index) => {
      const list = new Map(stage.chapters.flatMap(chapter => chapter.lessons).map(item => [item.id, item]))
      const done = [...list.values()].filter(item => item.status === 'COMPLETED').length
      const open = expanded.has(stage.id)
      return <section className="panel stage-panel" key={stage.id}>
        <button className="stage-toggle" aria-expanded={open} onClick={() => {
          setExpanded(current => { const next = new Set(current); if (next.has(stage.id)) next.delete(stage.id); else next.add(stage.id); return next })
        }}>
          <span className="stage-number">{String(index + 1).padStart(2, '0')}</span>
          <div><h3>{stage.title}</h3><p>{stage.description}</p></div>
          <span className="stage-count">{done} / {list.size} 完成</span><ChevronRight className={open ? 'chevron-down' : ''} size={19} />
        </button>
        {open && <div className="stage-content">{stage.chapters.length ? stage.chapters.map(chapter => <div className="chapter" key={chapter.id}>
          <h4><FolderOpen size={16} /> {chapter.title}</h4>
          {chapter.lessons.length ? chapter.lessons.map(item => <Link className="chapter-lesson" key={item.id} to={'/knowledge/' + item.id}>
            <span><BookOpen size={16} />{item.title}</span><span className="chapter-meta"><DifficultyChip level={item.difficulty} /><span>{item.minutes} 分钟</span><LessonStatus status={item.status} /><ChevronRight size={15} /></span>
          </Link>) : <p className="muted">这个章节暂无已发布内容。</p>}
        </div>) : <Empty title="暂无章节" />}</div>}
      </section>
    })}</div>
    {!tree.stages.length && <Empty title="这条路线暂无学习阶段" />}
  </>
}

export function StudyPage() {
  const { roadmapId } = useWorkspace()
  const resource = useResource<Schedule>(roadmapId ? '/study?roadmap=' + roadmapId : null)
  return <div className="page">
    <PageTitle title="每日学习" description="查看每周目标、每日任务和完成情况。" />
    {resource.error ? <ErrorState message={resource.error} retry={resource.refresh} /> : !roadmapId ? <Empty title="暂无已发布的学习路线" /> : !resource.data ? <Loading /> :
      <ScheduleView key={roadmapId} schedule={resource.data} refresh={resource.refresh} />}
  </div>
}

function ScheduleView({ schedule, refresh }: { schedule: Schedule; refresh: () => void }) {
  const [selection, setSelection] = useState('')
  const [day, setDay] = useState(() => schedule.plans.some(plan => plan.week === schedule.currentWeek) ? schedule.currentDay : 1)
  const plan = schedule.plans.find(item => item.id === selection) || schedule.plans.find(item => item.week === schedule.currentWeek) || schedule.plans[0]
  if (!plan) return <Empty title="这条路线暂无已发布的学习计划" />
  const tasks = plan.tasks.filter(task => task.day === day)
  return <div className="study-grid">
    <section className="panel study-plans"><PanelTitle title="每周计划" icon={<CalendarDays size={18} />} />
      {schedule.plans.map(item => <button key={item.id} className={'plan-button ' + (item.id === plan.id ? 'selected' : '')}
        onClick={() => { setSelection(item.id); setDay(item.week === schedule.currentWeek ? schedule.currentDay : 1) }}>
        <span>WEEK {String(item.week).padStart(2, '0')}</span><strong>{item.title}</strong>
        <small>{item.tasks.filter(task => task.completed).length} / {item.tasks.length} 已完成</small></button>)}
    </section>
    <section className="panel study-detail"><header><h2>{plan.title}</h2><p>{plan.description}</p></header>
      <div className="day-tabs" role="group" aria-label="选择学习日">{Array.from({ length: 7 }, (_, index) => index + 1).map(item =>
        <button key={item} className={item === day ? 'selected' : ''} aria-pressed={item === day} onClick={() => setDay(item)}>
          第 {item} 天 {plan.week === schedule.currentWeek && item === schedule.currentDay && <i />}
        </button>)}</div>
      <div className="task-progress"><span>{plan.week === schedule.currentWeek && schedule.currentDay === day ? '今天 · ' + formatDate(schedule.today) : '第 ' + day + ' 天'}</span>
        <strong>{tasks.filter(task => task.completed).length} / {tasks.length} 已完成</strong></div>
      {tasks.length ? <div className="task-list">{tasks.map(task => <TaskRow key={task.id} task={task} refresh={refresh} detailed />)}</div> : <Empty title="这一天暂无学习任务" />}
    </section>
  </div>
}

export function KnowledgePage({ mode = 'all' }: { mode?: 'all' | 'notes' | 'bookmarks' }) {
  const [params, setParams] = useSearchParams()
  const search = params.get('q') || ''
  const [input, setInput] = useState(search)
  const [level, setLevel] = useState('')
  useEffect(() => setInput(search), [search])
  const result = useResource<Lesson[]>(mode === 'all' ? '/knowledge?q=' + encodeURIComponent(search)
    : '/me/' + mode)
  const filtered = result.data?.filter(item => !level || item.difficulty === level)
  const title = mode === 'all' ? '知识点库' : mode === 'notes' ? '学习笔记' : '我的收藏'
  const desc = mode === 'all' ? '浏览 Agent 开发知识点，检索标题、标签与正文。' : mode === 'notes' ? '回顾在知识点中记录的理解与问题。' : '集中查看收藏的知识点。'

  function submit(event: FormEvent) {
    event.preventDefault()
    setParams(input.trim() ? { q: input.trim() } : {})
  }
  return <div className="page">
    <PageTitle title={title} description={desc} />
    {mode === 'all' && <div className="catalog-toolbar">
      <form className="inline-search" onSubmit={submit}><Search size={18} /><input value={input} aria-label="检索知识点" placeholder="搜索知识点，如 Embedding" maxLength={120} onChange={event => setInput(event.target.value)} /><button className="button primary small">搜索</button></form>
      <label className="filter"><SlidersHorizontal size={16} /><select value={level} onChange={event => setLevel(event.target.value)} aria-label="筛选难度"><option value="">所有难度</option><option value="BASIC">入门</option><option value="INTERMEDIATE">进阶</option><option value="ADVANCED">高级</option></select></label>
    </div>}
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !filtered ? <Loading /> : filtered.length ? <>
      <p className="catalog-count">{filtered.length} 个知识点</p>
      <div className="card-grid">{filtered.map(item => <LessonCard key={item.id} item={item} note={mode === 'notes'} />)}</div>
    </> : <Empty title={mode === 'notes' ? '还没有学习笔记' : mode === 'bookmarks' ? '还没有收藏' : '没有匹配的知识点'}
      action={mode !== 'all' && <Link to="/knowledge" className="text-link">浏览知识点 <ArrowRight size={15} /></Link>} />}
  </div>
}

function LessonCard({ item, note }: { item: Lesson; note: boolean }) {
  return <article className="panel lesson-card">
    <div className="card-top"><span className="icon-tile violet">{note ? <NotebookPen size={19} /> : <BookOpen size={19} />}</span><DifficultyChip level={item.difficulty} /></div>
    <h2><Link to={'/knowledge/' + item.id + (note ? '?tab=notes' : '')}>{item.title}</Link></h2>
    <p>{note ? item.note : item.summary}</p>
    <div className="tag-row">{item.tags.map(tag => <span className="chip neutral" key={tag}>{tag}</span>)}</div>
    <footer><span><Clock3 size={15} /> {item.minutes} 分钟</span><LessonStatus status={item.status} /></footer>
  </article>
}

export function LessonPage() {
  const { id } = useParams()
  const result = useResource<LessonDetails>('/knowledge/' + id)
  if (result.error) return <div className="page"><ErrorState message={result.error} retry={result.refresh} /></div>
  if (!result.data) return <div className="page"><Loading /></div>
  return <LessonView key={result.data.id} lesson={result.data} refresh={result.refresh} />
}

function LessonView({ lesson, refresh }: { lesson: LessonDetails; refresh: () => void }) {
  const { notify } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'notes' ? 'notes' : 'article'
  const [note, setNote] = useState(lesson.note || '')
  const [saving, setSaving] = useState(false)
  const [changing, setChanging] = useState(false)
  const [bookmarking, setBookmarking] = useState(false)
  const [coding, setCoding] = useState(false)
  const [tocCollapsed, setTocCollapsed] = useState(() => localStorage.getItem('oal-toc') === 'collapsed')
  const [toc, setToc] = useState<{ id: string; title: string; depth: number }[]>([])
  const [activeHeading, setActiveHeading] = useState('')
  const article = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const breadcrumb = lesson.locations[0]

  useEffect(() => {
    if (tab !== 'article' || !article.current) return
    const headings = [...article.current.querySelectorAll('h1, h2, h3, h4')]
    const entries = headings.map((element, index) => {
      const title = element.textContent || '章节'
      const id = 'section-' + (index + 1)
      element.id = id
      return { id, title, depth: Number(element.tagName.slice(1)) }
    })
    setToc(entries)
    let frame = 0
    function updateHeading() {
      frame = 0
      const current = headings.reduce((previous, heading) =>
        heading.getBoundingClientRect().top <= 110 ? heading : previous, headings[0])
      setActiveHeading(current?.id || '')
    }
    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(updateHeading)
    }
    scheduleUpdate()
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
    return () => {
      window.removeEventListener('scroll', scheduleUpdate)
      cancelAnimationFrame(frame)
    }
  }, [lesson.markdown, location.hash, tab])

  async function updateProgress(status: Progress) {
    setChanging(true)
    try { await api('/me/knowledge/' + lesson.id + '/progress', put({ status })); refresh() }
    catch (error) { notify(errorMessage(error), true) }
    finally { setChanging(false) }
  }

  async function saveNote(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try { await api('/me/knowledge/' + lesson.id + '/note', put({ markdown: note })); notify('学习笔记已保存'); refresh() }
    catch (error) { notify(errorMessage(error), true) }
    finally { setSaving(false) }
  }

  async function toggleBookmark() {
    setBookmarking(true)
    try { await api('/me/knowledge/' + lesson.id + '/bookmark', put({ bookmarked: !lesson.bookmarked })); refresh() }
    catch (error) { notify(errorMessage(error), true) }
    finally { setBookmarking(false) }
  }

  function toggleToc() {
    setTocCollapsed(current => {
      const next = !current
      localStorage.setItem('oal-toc', next ? 'collapsed' : 'expanded')
      return next
    })
  }

  const prereqs = lesson.relations.filter(item => item.kind === 'PREREQUISITE')
  const related = lesson.relations.filter(item => item.kind === 'RELATED')
  const hasSidebar = (tab === 'article' && toc.length > 0) || related.length > 0
  const codeCount = useMemo(() => (lesson.markdown.match(/^(?:```|~~~)(?:java|typescript|js|python|bash)\s*$/gim) || []).length, [lesson.markdown])
  return <div className="page article-page">
    <div className="article-bread"><Link to="/knowledge"><ArrowLeft size={15} /> 知识点库</Link>
      {breadcrumb && <><ChevronRight size={14} /><Link to="/roadmap">{breadcrumb.stageTitle}</Link><ChevronRight size={14} /><span>{breadcrumb.chapterTitle}</span></>}
    </div>
    <div className={'article-layout' + (coding ? ' coding-split' : (!hasSidebar || tocCollapsed) ? ' toc-collapsed' : '')}>
      <div className="article-main">
        <header className="article-heading">
          <div className="tag-row"><DifficultyChip level={lesson.difficulty} />{lesson.tags.map(tag => <span className="chip neutral" key={tag}>{tag}</span>)}</div>
          <h1>{lesson.title}</h1>{lesson.summary && <p>{lesson.summary}</p>}
          <div className="article-meta"><span><Clock3 size={16} /> 预计 {lesson.minutes} 分钟</span><LessonStatus status={lesson.status} />
            {codeCount > 0 && <span><CodeXml size={16} /> {codeCount} 段代码示例</span>}</div>
        </header>
        <div className="article-tabs">
          <div className="tabs" role="group" aria-label="知识点内容">
            <button className={tab === 'article' ? 'selected' : ''} aria-pressed={tab === 'article'} onClick={() => setParams({})}><BookOpen size={17} /> 知识讲解</button>
            <button className={tab === 'notes' ? 'selected' : ''} aria-pressed={tab === 'notes'} onClick={() => setParams({ tab: 'notes' })}><NotebookPen size={17} /> 我的笔记</button>
          </div>
          <div className="article-actions">
            <button type="button" className={'button small ' + (coding ? 'primary' : 'secondary')} onClick={() => setCoding(current => !current)}>
              <Terminal size={15} /> {coding ? '收起代码区' : '手写代码'}
            </button>
            {!coding && hasSidebar && (
              <button type="button" className="icon-button" aria-label={tocCollapsed ? '展开目录' : '收起目录'} title={tocCollapsed ? '展开目录' : '收起目录'} aria-expanded={!tocCollapsed} onClick={toggleToc}>
                {tocCollapsed ? <PanelRightOpen size={18} /> : <PanelRightClose size={18} />}
              </button>
            )}
            <button className={'icon-button' + (lesson.bookmarked ? ' is-bookmarked' : '')} aria-label={lesson.bookmarked ? '取消收藏' : '收藏知识点'} disabled={bookmarking} onClick={toggleBookmark}><Bookmark size={19} fill={lesson.bookmarked ? 'currentColor' : 'none'} /></button>
            <button className="icon-button" aria-label="导出 Markdown" onClick={() => saveFile(new Blob([lesson.markdown], { type: 'text/markdown;charset=utf-8' }), lesson.id + '.md')}><ArrowDownToLine size={18} /></button>
          </div>
        </div>
        {tab === 'article' ? <>
          {prereqs.length > 0 && <div className="prereq"><ListTree size={18} /><strong>前置知识</strong>{prereqs.map(item => <Link key={item.id} to={'/knowledge/' + item.id}>{item.title}</Link>)}</div>}
          <Markdown source={lesson.markdown} containerRef={article} />
          <div className="article-completion">
            <div><h2>更新学习状态</h2><p>根据实际掌握情况记录进度。</p></div>
            <div className="actions">
              {lesson.status === 'NEW' && <button className="button secondary" disabled={changing} onClick={() => updateProgress('IN_PROGRESS')}>标记学习中</button>}
              <button className={'button ' + (lesson.status === 'COMPLETED' ? 'secondary' : 'primary')} disabled={changing}
                onClick={() => updateProgress(lesson.status === 'COMPLETED' ? 'IN_PROGRESS' : 'COMPLETED')}><CircleCheck size={17} />{lesson.status === 'COMPLETED' ? '改为学习中' : '标记已完成'}</button>
            </div>
          </div>
        </> : <form className="note-editor" onSubmit={saveNote}>
          <label className="form-label">学习笔记<textarea className="field editor-area" placeholder="记录你的理解、代码实验和待解决的问题…" value={note} maxLength={30000} onChange={event => setNote(event.target.value)} /></label>
          <button className="button primary" disabled={saving}>保存笔记</button>
          {note.trim() && <div className="panel note-preview"><h2>预览</h2><Markdown source={note} /></div>}
        </form>}
      </div>
      {coding ? (
        <LessonCodePanel lessonId={lesson.id} lessonTitle={lesson.title} onClose={() => setCoding(false)} />
      ) : (hasSidebar && !tocCollapsed && (
        <aside className="article-sidebar">
          {tab === 'article' && toc.length > 0 && <nav aria-label="文档目录">
            <div className="sidebar-heading">
              <h2><ListTree size={17} /> 本页目录</h2>
              <button type="button" className="icon-button" aria-label="收起目录" title="收起目录" onClick={toggleToc}><PanelRightClose size={15} /></button>
            </div>
            {toc.map(item => <a className={item.depth >= 3 ? 'nested' : ''} key={item.id} aria-current={activeHeading === item.id ? 'location' : undefined} href={'#' + item.id}>{item.title}</a>)}</nav>}
          {related.length > 0 && <div className="related-articles"><h2><BookOpen size={16} /> 关联知识</h2>
            {related.map(item => <Link key={item.id} to={'/knowledge/' + item.id}>{item.title}<ChevronRight size={14} /></Link>)}</div>}
        </aside>
      ))}
    </div>
  </div>
}

import {
  Activity, ArrowRight, BookOpen, CalendarDays, Check, ChevronRight, CircleCheck, Clock3, CodeXml, Flame,
  FolderKanban, GraduationCap, Layers3, LibraryBig, Map as MapIcon, Play, RotateCcw, Target,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage, put, useResource } from './api'
import { HeroArt } from './components/hero-art'
import { Empty, ErrorState, formatDate, formatMinutes, Loading, localDay, PanelTitle, shiftDay } from './components/ui'
import { useWorkspace } from './context'
import { type DashboardData, type Stats, type Task, difficultyLabels, taskLabels } from './types'

export function Dashboard() {
  const { roadmapId, roadmaps } = useWorkspace()
  const resource = useResource<DashboardData>(roadmapId ? '/dashboard?roadmap=' + roadmapId : null)
  const data = resource.data
  const route = roadmaps.find(item => item.id === roadmapId)
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(new Date((data?.today || localDay()) + 'T12:00:00'))
  const completion = data?.total ? Math.round(data.completed * 100 / data.total) : 0
  const next = data?.next

  return <div className="page dashboard">
    <header className="dashboard-heading">
      <div><h1>学习工作台</h1></div>
      <span className="date-chip"><CalendarDays size={16} />{formatDate(data?.today || localDay())}<i />{weekday}</span>
    </header>
    <section className="dashboard-hero">
      <HeroArt />
      <div className="hero-content">
        <div className="hero-label"><MapIcon size={15} /> {route?.title || '当前学习路线'}</div>
        <h2>{next?.title || route?.title || '学习路线'}</h2>
        <p>{next?.stageTitle ? <>{next.stageTitle} <span className="hero-divider">/</span> 预计 {next.minutes} 分钟</> : '面向开发者的开源 Agent 学习与实战平台'}</p>
        <div className="hero-actions">
          <Link className="button hero-primary" to={next ? '/knowledge/' + next.id : '/roadmap'}><Play size={15} fill="currentColor" />{next?.status === 'IN_PROGRESS' ? '继续学习' : '开始学习'}</Link>
          <Link className="button hero-secondary" to="/roadmap"><MapIcon size={16} /> 学习路线</Link>
        </div>
      </div>
    </section>
    {resource.error ? <ErrorState message={resource.error} retry={resource.refresh} />
      : !roadmapId ? <Empty title="暂无已发布的学习路线" />
      : !data ? <Loading /> : <>
        <div className="metric-grid">
          <Metric icon={<Target size={20} />} color="violet" title="整体学习进度" value={completion} unit="%" foot="当前学习路线" bar={completion} />
          <Metric icon={<Flame size={20} />} color="orange" title="连续学习" value={data.streak} unit="天" foot="记录每天的学习活动" />
          <Metric icon={<Clock3 size={20} />} color="blue" title="累计学习时长" value={data.totalMinutes >= 60 ? Number((data.totalMinutes / 60).toFixed(1)) : data.totalMinutes}
            unit={data.totalMinutes >= 60 ? '小时' : '分钟'} foot={<Link to="/stats">查看学习统计 <ChevronRight size={12} /></Link>} />
          <Metric icon={<GraduationCap size={21} />} color="green" title="已掌握知识点" value={data.completed} unit={'/ ' + data.total} foot="已完成的路线知识点" />
        </div>
        <div className="dashboard-columns">
          <section className="panel today-panel">
            <PanelTitle title="今日学习任务" icon={<CalendarDays size={19} />} to="/study" action="完整计划" />
            <div className="task-progress"><span>第 {data.currentWeek} 周 · 第 {data.currentDay} 天</span><strong>{data.todayTasks.filter(task => task.completed).length} / {data.todayTasks.length} 已完成</strong></div>
            {data.todayTasks.length ? <div className="task-list">{data.todayTasks.map(task => <TaskRow key={task.id} task={task} refresh={resource.refresh} />)}</div>
              : <Empty title="今天暂无安排" action={<Link to="/study" className="text-link">查看往期计划 <ArrowRight size={15} /></Link>} />}
          </section>
          <section className="panel next-panel">
            <PanelTitle title="路线实战" icon={<FolderKanban size={19} />} to="/projects" action="全部项目" />
            {data.project ? <div className="next-detail">
              <div className="next-meta"><DifficultyChip level={data.project.difficulty} /></div>
              <h3><Link to={'/projects/' + data.project.id}>{data.project.title}</Link></h3>
              <p>{data.project.summary}</p>
              <Link className="text-link" to={'/projects/' + data.project.id}>查看开发任务</Link>
            </div> : <Empty title="当前路线暂无实战项目" />}
            <div className="review-strip"><span className="icon-tile blue"><RotateCcw size={16} /></span><div><strong>待复习面试题</strong><small>{data.dueReview} 道到期</small></div>
              <Link to="/interview?filter=due" aria-label="查看待复习面试题" className="icon-button"><ChevronRight size={17} /></Link></div>
          </section>
          <section className="panel activity-panel"><PanelTitle title="学习活跃度" icon={<Activity size={19} />} to="/stats" action="学习统计" /><Heatmap stats={data} /></section>
          <section className="panel recent-panel">
            <PanelTitle title="最近学习" icon={<LibraryBig size={19} />} to="/knowledge" action="知识点库" />
            {data.recent.length ? <div className="compact-list">{data.recent.map(lesson => <Link key={lesson.id} to={'/knowledge/' + lesson.id}><span>{lesson.title}</span><ChevronRight size={15} /></Link>)}</div>
              : <Empty title="标记学习进度后，这里会显示最近学习的知识点。" />}
          </section>
        </div>
      </>}
  </div>
}

function Metric({ icon, color, title, value, unit, foot, bar }: {
  icon: ReactNode; color: string; title: string; value: number; unit: string; foot: ReactNode; bar?: number
}) {
  return <div className="panel metric">
    <div className="metric-heading"><span>{title}</span><span className={'icon-tile ' + color}>{icon}</span></div>
    <div className="metric-number"><strong>{value}</strong><span>{unit}</span></div>
    {bar === undefined ? <div className="metric-foot">{foot}</div>
      : <div className="metric-progress" aria-label={title + ' ' + value + '%'}><span style={{ width: bar + '%' }} /></div>}
  </div>
}

export function TaskRow({ task, refresh, detailed = false }: { task: Task; refresh: () => void; detailed?: boolean }) {
  const [busy, setBusy] = useState(false)
  const { notify } = useWorkspace()
  const Icon = task.kind === 'CODE' ? CodeXml : task.kind === 'REVIEW' ? RotateCcw : BookOpen
  async function toggle() {
    setBusy(true)
    try { await api('/me/tasks/' + task.id, put({ completed: !task.completed })); refresh() }
    catch (error) { notify(errorMessage(error), true) }
    finally { setBusy(false) }
  }
  return <div className={'task-row' + (task.completed ? ' is-done' : '')}>
    <button className="task-check" role="checkbox" aria-checked={task.completed} aria-label={task.title + (task.completed ? '，取消完成' : '，标记完成')} onClick={toggle} disabled={busy}>{task.completed && <Check size={14} strokeWidth={2.8} />}</button>
    <div className="task-body">
      {task.knowledgeIds.length ? <Link to={'/knowledge/' + task.knowledgeIds[0]}>{task.title}</Link> : <strong>{task.title}</strong>}
      {detailed && <p>{task.instructions}</p>}
      {detailed && task.knowledgeIds.length > 1 && <div className="task-links">{task.knowledgeIds.slice(1).map(id => <Link className="text-link" to={'/knowledge/' + id} key={id}>{id} <ArrowRight size={13} /></Link>)}</div>}
      <span><Icon size={13} /> {taskLabels[task.kind]} <i /> {task.minutes} 分钟</span>
    </div>
    {task.knowledgeIds.length > 0 && <Link to={'/knowledge/' + task.knowledgeIds[0]} className="icon-button task-arrow" aria-label={'打开' + task.title}><ChevronRight size={17} /></Link>}
  </div>
}

export function Heatmap({ stats }: { stats: Stats }) {
  const activity = new Map(stats.activity.map(item => [item.day, item.minutes]))
  const activeCount = stats.activity.length
  const first = shiftDay(stats.today, -111)
  return <div className="heatmap">
    <div className="heatmap-summary"><span>最近 16 周 · 活跃 {activeCount} 天</span><span>少 <i /><i /><i /><i /> 多</span></div>
    <div className="heatmap-grid" aria-label={'最近 16 周活跃 ' + activeCount + ' 天'}>
      {Array.from({ length: 112 }, (_, i) => {
        const day = shiftDay(first, i)
        const minutes = activity.get(day)
        const level = minutes === undefined ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : 3
        return <span key={day} data-level={level} title={day + (minutes === undefined ? ' · 无学习活动' : minutes === 0 ? ' · 有学习活动' : ' · ' + formatMinutes(minutes))} />
      })}
    </div>
    <div className="heatmap-months"><span>{formatDate(first)}</span><span>{formatDate(stats.today)}</span></div>
  </div>
}

export function LessonStatus({ status }: { status: 'NEW' | 'IN_PROGRESS' | 'COMPLETED' }) {
  if (status === 'COMPLETED') return <span className="inline-status completed"><CircleCheck size={15} /> 已完成</span>
  if (status === 'IN_PROGRESS') return <span className="inline-status in-progress"><Layers3 size={15} /> 学习中</span>
  return <span className="inline-status">未开始</span>
}

export function DifficultyChip({ level }: { level: keyof typeof difficultyLabels }) {
  return <span className={'chip ' + (level === 'BASIC' ? 'green' : level === 'INTERMEDIATE' ? 'violet' : 'orange')}>{difficultyLabels[level]}</span>
}

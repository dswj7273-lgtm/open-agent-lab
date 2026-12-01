import { ArrowLeft, ArrowRight, BookOpen, Box, BriefcaseBusiness, Clock3, CodeXml, Eye, FolderKanban, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, errorMessage, post, put, useResource } from './api'
import { Markdown } from './components/markdown'
import { Empty, ErrorState, formatDate, formatMinutes, Loading, PageTitle, PanelTitle, shiftDay } from './components/ui'
import { useWorkspace } from './context'
import { DifficultyChip, Heatmap } from './dashboard'
import { type Answer, type Mastery, type Project, type ProjectDetails, type Question, type Stats, masteryLabels } from './types'

const projectIcons = [CodeXml, FolderKanban, Box, BriefcaseBusiness]

export function Projects() {
  const { roadmapId } = useWorkspace()
  const result = useResource<Project[]>(roadmapId ? '/projects?roadmap=' + roadmapId : null)
  return <div className="page">
    <PageTitle title="项目实战" description="用完整项目串联模型调用、检索、Agent 工作流与全栈工程化。" />
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !roadmapId ? <Empty title="暂无已发布的学习路线" /> : !result.data ? <Loading />
      : result.data.length ? <div className="card-grid project-grid">{result.data.map((item, index) => {
        const Icon = projectIcons[index % projectIcons.length]
        return <article className="panel lesson-card project-card" key={item.id}><div className="card-top"><span className="icon-tile violet"><Icon size={22} /></span><DifficultyChip level={item.difficulty} /></div>
          <h2><Link to={'/projects/' + item.id}>{item.title}</Link></h2><p>{item.summary}</p>
          <Link className="text-link" to={'/projects/' + item.id}>查看实战任务 <ArrowRight size={15} /></Link></article>
      })}</div> : <Empty title="这条路线暂无实战项目" />}
  </div>
}

export function ProjectPage() {
  const { id } = useParams()
  const result = useResource<ProjectDetails>('/projects/' + id)
  return <div className="page article-page">
    <div className="article-bread"><Link to="/projects"><ArrowLeft size={15} /> 项目实战</Link></div>
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !result.data ? <Loading /> : <div className="article-main project-article">
      <header className="article-heading"><DifficultyChip level={result.data.difficulty} /><h1>{result.data.title}</h1><p>{result.data.summary}</p></header>
      <Markdown source={result.data.markdown} />
    </div>}
  </div>
}

export function Interview() {
  const [params, setParams] = useSearchParams()
  const filter = params.get('filter') || ''
  const [category, setCategory] = useState('')
  const result = useResource<Question[]>(filter === 'due' ? '/questions?due=true' : '/questions')
  const categories = Array.from(new Set(result.data?.map(item => item.category) || []))
  const questions = result.data?.filter(item => (!category || item.category === category) && (filter !== 'wrong' || item.mastery === 'WRONG'))

  return <div className="page">
    <PageTitle title="面试题库" description="先独立作答，再对照原理与精简答案。标记掌握程度可安排下次复习。" />
    <div className="catalog-toolbar">
      <div className="segmented" role="group" aria-label="筛选题目">{[['', '全部题目'], ['due', '待复习'], ['wrong', '错题本']].map(([value, label]) =>
        <button key={label} aria-pressed={filter === value} className={filter === value ? 'selected' : ''} onClick={() => { setCategory(''); setParams(value ? { filter: value } : {}) }}>{label}</button>)}</div>
      <select className="field select-field" aria-label="题目分类" value={category} onChange={event => setCategory(event.target.value)}><option value="">全部分类</option>{categories.map(value => <option key={value}>{value}</option>)}</select>
    </div>
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !questions ? <Loading /> : questions.length ? <div className="question-list">{questions.map(item => <QuestionCard key={item.id} question={item} refresh={result.refresh} />)}</div>
      : <Empty title={filter === 'due' ? '今天没有到期的复习题' : filter === 'wrong' ? '错题本暂无记录' : '没有匹配的题目'} />}
  </div>
}

function QuestionCard({ question, refresh }: { question: Question; refresh: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { notify } = useWorkspace()
  const result = useResource<Answer>(open ? '/questions/' + question.id + '/answer' : null)

  async function rate(mastery: Mastery) {
    setBusy(true)
    try { await api('/me/questions/' + question.id, put({ mastery })); refresh(); notify('掌握程度已更新') }
    catch (error) { notify(errorMessage(error), true) }
    finally { setBusy(false) }
  }

  return <article className="panel question-card">
    <div className="tag-row"><span className="chip neutral">{question.category}</span><DifficultyChip level={question.difficulty} />
      {question.mastery && <span className={'chip ' + (question.mastery === 'WRONG' ? 'orange' : 'violet')}>{masteryLabels[question.mastery]}</span>}</div>
    <h2>{question.title}</h2>
    <div className="question-actions"><button className="button secondary small" onClick={() => setOpen(!open)} aria-expanded={open}><Eye size={16} /> {open ? '收起答案' : '查看答案'}</button>
      {question.reviewOn && <small><Clock3 size={14} /> 复习日期 {formatDate(question.reviewOn)}</small>}</div>
    {open && (result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !result.data ? <Loading /> : <div className="answer">
      <h3>面试精简版</h3><Markdown source={result.data.shortAnswer} /><h3>原理解析</h3><Markdown source={result.data.answer} />
      {result.data.knowledgeIds.length > 0 && <div className="answer-links"><BookOpen size={16} />{result.data.knowledgeIds.map(id => <Link to={'/knowledge/' + id} key={id}>查看关联知识 <ArrowRight size={14} /></Link>)}</div>}
      <div className="answer-rating"><strong>掌握程度</strong>{(Object.keys(masteryLabels) as Mastery[]).map(value =>
        <button key={value} className={'button small ' + (question.mastery === value ? 'primary' : 'secondary')} disabled={busy} onClick={() => rate(value)}>{value === 'WRONG' ? '记为错题' : masteryLabels[value]}</button>)}</div>
    </div>)}
  </article>
}

export function Statistics() {
  const result = useResource<Stats>('/me/stats')
  const { notify } = useWorkspace()
  const [minutes, setMinutes] = useState('25')
  const [busy, setBusy] = useState(false)
  const [period, setPeriod] = useState(7)

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try { await api('/me/study-time', post({ minutes: Number(minutes) })); result.refresh(); notify('今日学习时长已记录') }
    catch (error) { notify(errorMessage(error), true) }
    finally { setBusy(false) }
  }

  return <div className="page">
    <PageTitle title="学习统计" description="查看学习节奏、累计时长与每天的学习活跃度。" />
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !result.data ? <Loading /> : <>
      <section className="panel time-panel">
        <div><span className="icon-tile blue"><Clock3 size={21} /></span><div><h2>记录学习时长</h2><p>累计 {formatMinutes(result.data.totalMinutes)} · 连续 {result.data.streak} 天</p></div></div>
        <form onSubmit={save}><label className="time-input"><input type="number" min={1} max={720} required value={minutes} onChange={event => setMinutes(event.target.value)} aria-label="学习时长（分钟）" /> 分钟</label>
          <button className="button primary" disabled={busy}><Plus size={16} /> 记录今天</button></form>
      </section>
      <section className="panel stats-panel"><PanelTitle title="学习活跃度" /><Heatmap stats={result.data} /></section>
      <section className="panel stats-panel">
        <div className="chart-header"><PanelTitle title="学习时长趋势" /><div className="segmented">{[1, 7, 30].map(days => <button className={period === days ? 'selected' : ''} aria-pressed={period === days} key={days} onClick={() => setPeriod(days)}>{days === 1 ? '今日' : '近 ' + days + ' 天'}</button>)}</div></div>
        <StudyChart stats={result.data} period={period} />
      </section>
    </>}
  </div>
}

function StudyChart({ stats, period }: { stats: Stats; period: number }) {
  const activity = new Map(stats.activity.map(item => [item.day, item.minutes]))
  const days = Array.from({ length: period }, (_, index) => shiftDay(stats.today, index + 1 - period))
  const total = days.reduce((sum, day) => sum + (activity.get(day) || 0), 0)
  const maximum = Math.max(30, ...days.map(day => activity.get(day) || 0))
  return <div className="study-chart"><p>区间共学习 {formatMinutes(total)}</p>
    <div className="chart-columns" aria-label={'学习时长 ' + formatMinutes(total)}>
      {days.map((day, index) => <div className="chart-column" title={day + ' · ' + formatMinutes(activity.get(day) || 0)} key={day}>
        <div><span style={{ height: Math.max(1.5, (activity.get(day) || 0) / maximum * 100) + '%' }} /></div>
        <small>{period < 8 || index % 5 === 0 ? formatDate(day) : '\u00a0'}</small>
      </div>)}
    </div>
  </div>
}

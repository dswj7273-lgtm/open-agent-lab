import {
  ArrowDownToLine, BookOpen, ChevronRight, CircleCheck, CloudUpload, CodeXml, FileText, History, ImagePlus,
  PackageOpen, Plus, Save, SquarePen, Upload,
} from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { api, downloadPackage, errorMessage, put, saveFile, useResource } from './api'
import { Markdown } from './components/markdown'
import { Empty, ErrorState, formatDate, Loading, PageTitle, PanelTitle } from './components/ui'
import { useWorkspace } from './context'
import { type AdminContent, type Article, type Difficulty, type PackageIndex, type Revision } from './types'

const ID_PATTERN = '[a-z0-9][a-z0-9\\-]{0,99}'
const VERSION_PATTERN = '(0|[1-9][0-9]{0,8})[.](0|[1-9][0-9]{0,8})[.](0|[1-9][0-9]{0,8})'
const draft: Article = {
  metadata: { id: '', title: '', summary: '', difficulty: 'BASIC', minutes: 30, tags: [],
    published: false, placements: [], relations: [] }, markdown: '',
}

type Entity = 'roadmaps' | 'stages' | 'chapters' | 'plans' | 'tasks'
type Mode = 'knowledge' | 'markdown' | Entity
const modes: [Mode, string][] = [
  ['knowledge', '知识点'], ['markdown', '批量导入'], ['roadmaps', '学习路线'], ['stages', '阶段'],
  ['chapters', '章节'], ['plans', '每周计划'], ['tasks', '每日任务'],
]
type Choice = { id: string; title: string }
type Field = { key: string; label: string; type?: 'text' | 'number' | 'textarea' | 'select' | 'checkbox' | 'multi'; min?: number; max?: number; options?: Choice[]; optional?: boolean }

export function AdminPage() {
  const source = useResource<AdminContent>('/admin/content')
  const { refreshRoadmaps } = useWorkspace()
  const [mode, setMode] = useState<Mode>('knowledge')
  const [selection, setSelection] = useState('')
  const [editorKey, setEditorKey] = useState(0)

  function refresh() { source.refresh(); refreshRoadmaps() }
  function select(id: string) { setSelection(id); setEditorKey(key => key + 1) }

  return <div className="page">
    <PageTitle title="内容管理" description="编辑 Markdown，维护路线、章节以及每周学习任务。" />
    <div className="admin-tabs" role="group" aria-label="内容类型">{modes.map(([value, label]) =>
      <button className={mode === value ? 'selected' : ''} aria-pressed={mode === value} key={value} onClick={() => { setMode(value); select('') }}>{label}</button>)}</div>
    {source.error ? <ErrorState message={source.error} retry={source.refresh} /> : !source.data ? <Loading />
      : mode === 'markdown' ? <BulkMarkdown content={source.data} refresh={refresh} />
      : <div className="admin-grid">
        <AdminList items={source.data[mode]} selection={selection} select={select} title={modes.find(([value]) => value === mode)![1]} />
        {mode === 'knowledge' ? <ArticleEditorLoader key={editorKey} id={selection} content={source.data} saved={id => { refresh(); if (selection !== id) select(id) }} />
          : <StructureEditor key={editorKey} mode={mode} id={selection} content={source.data} saved={id => { refresh(); if (selection !== id) select(id) }} />}
      </div>}
  </div>
}

function AdminList({ items, selection, select, title }: { items: Choice[]; selection: string; select: (id: string) => void; title: string }) {
  const [query, setQuery] = useState('')
  const normalized = query.trim().toLowerCase()
  return <section className="panel admin-list">
    <header><h2>{title}</h2><button className="button secondary small" onClick={() => select('')}><Plus size={15} /> 新建</button></header>
    <input aria-label={'筛选' + title} type="search" className="field" placeholder="按名称或 ID 筛选" value={query} onChange={event => setQuery(event.target.value)} />
    <div>{items.filter(item => (item.title + ' ' + item.id).toLowerCase().includes(normalized)).map(item =>
      <button key={item.id} onClick={() => select(item.id)} className={selection === item.id ? 'selected' : ''}>
        <span><strong>{item.title}</strong><small>{item.id}</small></span><ChevronRight size={15} /></button>)}</div>
  </section>
}

function ArticleEditorLoader({ id, content, saved }: { id: string; content: AdminContent; saved: (id: string) => void }) {
  const result = useResource<Article>(id ? '/admin/content/knowledge/' + id : null)
  if (result.error) return <ErrorState message={result.error} retry={result.refresh} />
  if (id && !result.data) return <Loading />
  return <ArticleEditor article={result.data || draft} content={content} saved={saved} />
}

function ArticleEditor({ article, content, saved }: { article: Article; content: AdminContent; saved: (id: string) => void }) {
  const [value, setValue] = useState(article)
  const [tags, setTags] = useState(article.metadata.tags.join('，'))
  const [tab, setTab] = useState<'edit' | 'preview' | 'revisions'>('edit')
  const [working, setWorking] = useState(false)
  const [uploading, setUploading] = useState(false)
  const { notify } = useWorkspace()
  const input = useRef<HTMLInputElement>(null)
  const revisions = useResource<Revision[]>(article.metadata.id && tab === 'revisions'
    ? '/admin/content/knowledge/' + article.metadata.id + '/revisions' : null)
  const meta = value.metadata

  function edit<K extends keyof Article['metadata']>(key: K, next: Article['metadata'][K]) {
    setValue(current => ({ ...current, metadata: { ...current.metadata, [key]: next } }))
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!value.markdown.trim()) { notify('请输入 Markdown 正文', true); setTab('edit'); return }
    if (meta.placements.some(item => !item.chapterId) || meta.relations.some(item => !item.relatedId)) {
      notify('请选择关联章节与知识点，或移除空关联。', true)
      return
    }
    setWorking(true)
    try {
      const next = { ...value, metadata: { ...meta, tags: Array.from(new Set(tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean))) } }
      const response = await api<Article>('/admin/content/knowledge', put(next))
      setValue(response)
      saved(response.metadata.id)
      revisions.refresh()
      notify('知识点已保存')
    } catch (error) { notify(errorMessage(error), true) }
    finally { setWorking(false) }
  }

  async function image(file: File) {
    setUploading(true)
    const data = new FormData()
    data.append('file', file)
    try {
      const response = await api<{ name: string }>('/admin/content/assets', { method: 'POST', body: data })
      setValue(current => ({ ...current, markdown: current.markdown + '\n\n![图片](assets/' + response.name + ')\n' }))
      setTab('edit')
      notify('图片已插入 Markdown')
    } catch (error) { notify(errorMessage(error), true) }
    finally { setUploading(false); if (input.current) input.current.value = '' }
  }

  return <section className="panel admin-editor">
    <form onSubmit={save}>
      <header className="admin-editor-heading"><h2><SquarePen size={19} />{article.metadata.id ? '编辑知识点' : '新建知识点'}</h2>
        <button className="button primary small" disabled={working || uploading}><Save size={16} /> 保存知识点</button></header>
      <div className="form-grid">
        <label className="form-label">资源 ID<input className="field" pattern={ID_PATTERN} required readOnly={!!article.metadata.id} placeholder="embedding-basics" value={meta.id} onChange={event => edit('id', event.target.value)} /></label>
        <label className="form-label">标题<input className="field" required maxLength={120} value={meta.title} onChange={event => edit('title', event.target.value)} /></label>
        <label className="form-label form-span">摘要<textarea className="field" rows={2} maxLength={4000} value={meta.summary} onChange={event => edit('summary', event.target.value)} /></label>
        <label className="form-label">难度<select className="field" value={meta.difficulty} onChange={event => edit('difficulty', event.target.value as Difficulty)}>
          <option value="BASIC">入门</option><option value="INTERMEDIATE">进阶</option><option value="ADVANCED">高级</option></select></label>
        <label className="form-label">预计学习分钟<input className="field" type="number" required min={1} max={1440} value={meta.minutes} onChange={event => edit('minutes', Number(event.target.value))} /></label>
        <label className="form-label">标签<input className="field" value={tags} placeholder="用逗号分隔" onChange={event => setTags(event.target.value)} /></label>
        <label className="check-label"><input type="checkbox" checked={meta.published} onChange={event => edit('published', event.target.checked)} /> 发布到学习端</label>
      </div>
      <div className="admin-relations">
        <header><h3>所属章节</h3><button type="button" className="button secondary small" onClick={() => edit('placements', [...meta.placements, { chapterId: '', position: 0 }])}><Plus size={14} /> 添加章节</button></header>
        {meta.placements.map((item, index) => <div className="relation-row" key={index}>
          <select className="field" aria-label="关联章节" value={item.chapterId} onChange={event => edit('placements', meta.placements.map((part, i) => i === index ? { ...part, chapterId: event.target.value } : part))}>
            <option value="">请选择章节</option>{content.chapters.map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}</select>
          <input className="field" aria-label="知识点排序" type="number" min={0} required value={item.position} onChange={event => edit('placements', meta.placements.map((part, i) => i === index ? { ...part, position: Number(event.target.value) } : part))} />
          <button type="button" className="button secondary small" onClick={() => edit('placements', meta.placements.filter((_, i) => i !== index))}>移除</button></div>)}
        <header><h3>关联知识</h3><button type="button" className="button secondary small" onClick={() => edit('relations', [...meta.relations, { relatedId: '', kind: 'PREREQUISITE' }])}><Plus size={14} /> 添加关联</button></header>
        {meta.relations.map((item, index) => <div className="relation-row" key={index}>
          <select className="field" aria-label="关联知识点" value={item.relatedId} onChange={event => edit('relations', meta.relations.map((part, i) => i === index ? { ...part, relatedId: event.target.value } : part))}>
            <option value="">请选择知识点</option>{content.knowledge.filter(option => option.id !== meta.id).map(option => <option key={option.id} value={option.id}>{option.title}</option>)}</select>
          <select className="field" aria-label="关联类型" value={item.kind} onChange={event => edit('relations', meta.relations.map((part, i) =>
            i === index ? { ...part, kind: event.target.value as 'RELATED' | 'PREREQUISITE' } : part))}><option value="PREREQUISITE">前置知识</option><option value="RELATED">相关知识</option></select>
          <button type="button" className="button secondary small" onClick={() => edit('relations', meta.relations.filter((_, i) => i !== index))}>移除</button></div>)}
      </div>
      <div className="editor-box">
        <div className="editor-toolbar"><div className="tabs" role="group" aria-label="编辑器模式">
          <button type="button" className={tab === 'edit' ? 'selected' : ''} onClick={() => setTab('edit')}><CodeXml size={16} /> 编辑</button>
          <button type="button" className={tab === 'preview' ? 'selected' : ''} onClick={() => setTab('preview')}><BookOpen size={16} /> 预览</button>
          {article.metadata.id && <button type="button" className={tab === 'revisions' ? 'selected' : ''} onClick={() => setTab('revisions')}><History size={16} /> 历史</button>}
        </div><div className="editor-actions">
          <input ref={input} type="file" hidden accept=".png,.jpg,.jpeg,.gif,.webp" onChange={event => { const file = event.target.files?.[0]; if (file) void image(file) }} />
          <button type="button" className="icon-button" disabled={uploading} onClick={() => input.current?.click()} aria-label="插入图片"><ImagePlus size={19} /></button>
          <button type="button" className="icon-button" aria-label="导出Markdown" disabled={!value.markdown} onClick={() => saveFile(new Blob([value.markdown], { type: 'text/markdown;charset=utf-8' }), (meta.id || 'article') + '.md')}><ArrowDownToLine size={18} /></button>
        </div></div>
        {tab === 'edit' ? <textarea className="editor-area" aria-label="Markdown 正文" placeholder="## 学习目标" value={value.markdown} maxLength={400000}
          onChange={event => setValue(current => ({ ...current, markdown: event.target.value }))} />
          : tab === 'preview' ? <div className="editor-preview">{value.markdown ? <Markdown source={value.markdown} /> : <Empty title="输入 Markdown 后可预览" />}</div>
          : <div className="editor-preview">{revisions.error ? <ErrorState message={revisions.error} retry={revisions.refresh} /> : !revisions.data ? <Loading />
            : revisions.data.map(revision => <div className="revision-row" key={revision.id}><div><strong>{revision.title}</strong><small>{formatDate(revision.createdAt, true)} · 版本 {revision.id}</small></div>
              <button className="button secondary small" type="button" onClick={() => {
                setValue(current => ({ metadata: { ...current.metadata, title: revision.title }, markdown: revision.markdown }))
                setTab('edit')
                notify('已载入历史内容，保存后生效')
              }}>载入此版本</button></div>)}</div>}
      </div>
    </form>
  </section>
}

function BulkMarkdown({ content, refresh }: { content: AdminContent; refresh: () => void }) {
  const { notify } = useWorkspace()
  const [files, setFiles] = useState<File[]>([])
  const [chapter, setChapter] = useState('')
  const [working, setWorking] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  async function upload(event: FormEvent) {
    event.preventDefault()
    const data = new FormData()
    for (const file of files) data.append('files', file)
    if (chapter) data.append('chapterId', chapter)
    setWorking(true)
    try {
      const result = await api<{ count: number }>('/admin/content/markdown', { method: 'POST', body: data })
      setFiles([]); if (input.current) input.current.value = ''
      refresh()
      notify('已导入 ' + result.count + ' 篇 Markdown')
    } catch (error) { notify(errorMessage(error), true) }
    finally { setWorking(false) }
  }

  return <section className="panel upload-panel"><PanelTitle title="批量导入 Markdown" icon={<Upload size={19} />} />
    <p>每次最多 30 篇 UTF-8 Markdown。文件名用于匹配资源 ID，新内容以草稿创建。更新现有内容时会保留其分类和学习记录。</p>
    <form className="stacked-form" onSubmit={upload}>
      <label className="file-picker"><FileText size={22} /><span>{files.length ? '已选 ' + files.length + ' 个文件' : '选择 .md 文件'}</span>
        <input ref={input} type="file" accept=".md,text/markdown" multiple required onChange={event => setFiles(Array.from(event.target.files || []))} /></label>
      <label className="form-label">新知识点的所属章节<select className="field" value={chapter} onChange={event => setChapter(event.target.value)}>
        <option value="">暂不关联</option>{content.chapters.map(choice => <option key={choice.id} value={choice.id}>{choice.title}</option>)}</select></label>
      <button className="button primary" disabled={!files.length || working}><Upload size={17} /> {working ? '正在导入…' : '导入 Markdown'}</button>
    </form>
  </section>
}

function structureFields(mode: Entity, content: AdminContent): Field[] {
  const description: Field = { key: 'description', label: '简介', type: 'textarea', max: 4000, optional: true }
  const order: Field = { key: 'position', label: '排序值', type: 'number', min: 0 }
  const published: Field = { key: 'published', label: '发布到学习端', type: 'checkbox' }
  const roadmap: Field = { key: 'roadmapId', label: '所属路线', type: 'select', options: content.roadmaps }
  const groups: Record<Entity, Field[]> = {
    roadmaps: [{ key: 'audience', label: '目标学习者', max: 80 }, description, order, published],
    stages: [roadmap, description, order],
    chapters: [{ key: 'stageId', label: '所属阶段', type: 'select', options: content.stages }, order],
    plans: [roadmap, description, { key: 'week', label: '学习周', type: 'number', min: 1, max: 260 }, published],
    tasks: [{ key: 'planId', label: '所属周计划', type: 'select', options: content.plans },
      { key: 'day', label: '计划内第几天', type: 'number', min: 1, max: 7 },
      { key: 'kind', label: '任务类型', type: 'select', options: [{ id: 'READ', title: '知识学习' }, { id: 'CODE', title: '代码实战' }, { id: 'REVIEW', title: '复习巩固' }] },
      { key: 'minutes', label: '预计学习分钟', type: 'number', min: 1, max: 1440 }, order,
      { key: 'instructions', label: '任务说明与验收条件', type: 'textarea', max: 30000 },
      { key: 'knowledgeIds', label: '关联知识点（可多选）', type: 'multi', options: content.knowledge }],
  }
  return [{ key: 'id', label: '资源 ID' }, { key: 'title', label: '名称', max: 120 }, ...groups[mode]]
}

function StructureEditor({ mode, id, content, saved }: { mode: Entity; id: string; content: AdminContent; saved: (id: string) => void }) {
  const fields = structureFields(mode, content)
  const current = content[mode].find(item => item.id === id)
  const [values, setValues] = useState<Record<string, unknown>>(() => current || Object.fromEntries(fields.map(field =>
    [field.key, field.type === 'number' ? field.min : field.type === 'checkbox' ? false : field.type === 'multi' ? [] : ''])))
  const [busy, setBusy] = useState(false)
  const { notify } = useWorkspace()
  function set(key: string, value: unknown) { setValues(previous => ({ ...previous, [key]: value })) }

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await api('/admin/content/' + mode, put(values))
      saved(String(values.id))
      notify('内容已保存')
    } catch (error) { notify(errorMessage(error), true) }
    finally { setBusy(false) }
  }

  function field(config: Field): ReactNode {
    const key = config.key
    const value = values[key]
    if (config.type === 'textarea') return <textarea className="field" required={!config.optional} rows={4} maxLength={config.max}
      value={String(value || '')} onChange={event => set(key, event.target.value)} />
    if (config.type === 'select') return <select className="field" required value={String(value || '')} onChange={event => set(key, event.target.value)}>
      <option value="">请选择</option>{config.options?.map(option => <option value={option.id} key={option.id}>{option.title}</option>)}</select>
    if (config.type === 'multi') return <select className="field multi-select" multiple value={value as string[]}
      onChange={event => set(key, Array.from(event.target.selectedOptions).map(option => option.value))}>
      {config.options?.map(option => <option value={option.id} key={option.id}>{option.title}</option>)}</select>
    return <input className="field" type={config.type || 'text'} required={!config.optional} min={config.min}
      max={config.type === 'number' ? config.max : undefined} maxLength={config.type !== 'number' ? config.max : undefined}
      readOnly={key === 'id' && !!id} pattern={key === 'id' ? ID_PATTERN : undefined} value={String(value ?? '')}
      onChange={event => set(key, config.type === 'number' ? event.target.valueAsNumber : event.target.value)} />
  }

  return <section className="panel admin-editor"><form onSubmit={save}>
    <header className="admin-editor-heading"><h2><SquarePen size={18} /> {id ? '编辑' : '新建'}{modes.find(([value]) => value === mode)?.[1]}</h2>
      <button className="button primary small" disabled={busy}><Save size={16} /> 保存</button></header>
    <div className="form-grid">{fields.map(config => config.type === 'checkbox'
      ? <label className="check-label" key={config.key}><input type="checkbox" checked={Boolean(values[config.key])} onChange={event => set(config.key, event.target.checked)} />{config.label}</label>
      : <label className={'form-label ' + (config.type === 'textarea' || config.type === 'multi' ? 'form-span' : '')} key={config.key}>{config.label}{field(config)}</label>)}</div>
  </form></section>
}

export function ResourcePage() {
  const result = useResource<PackageIndex>('/admin/packages')
  const { notify, refreshRoadmaps } = useWorkspace()
  const [file, setFile] = useState<File>()
  const [working, setWorking] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [identifier, setIdentifier] = useState('open-agent-lab-local')
  const [name, setName] = useState('我的学习资源')
  const [version, setVersion] = useState('1.0.0')
  const input = useRef<HTMLInputElement>(null)

  async function upload(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    setWorking(true)
    const data = new FormData()
    data.append('file', file)
    try {
      const response = await api<{ message: string }>('/admin/packages', { method: 'POST', body: data })
      notify(response.message); setFile(undefined); if (input.current) input.current.value = ''
      refreshRoadmaps()
    } catch (error) { notify(errorMessage(error), true) }
    finally { setWorking(false); result.refresh() }
  }

  async function sendExport(event: FormEvent) {
    event.preventDefault()
    setExporting(true)
    try {
      await downloadPackage('/admin/packages/export', { packageId: identifier, name, version, edition: 'custom',
        language: 'zh-CN', schemaVersion: 1, author: 'open-agent-lab', description: '本地学习内容快照' }, identifier + '-' + version + '.zip')
      notify('资源包已导出')
    } catch (error) { notify(errorMessage(error), true) }
    finally { setExporting(false) }
  }

  return <div className="page">
    <PageTitle title="资源管理" description="管理基础资源与独立分发的课程包。导入和导出均限学习内容。" />
    {result.error ? <ErrorState message={result.error} retry={result.refresh} /> : !result.data ? <Loading /> : <>
      <div className="card-grid package-grid">{result.data.installed.map(item => <section className="panel package-card" key={item.id}>
        <div className="card-top"><span className="icon-tile violet"><PackageOpen size={23} /></span><span className="chip green"><CircleCheck size={13} /> 已安装</span></div>
        <h2>{item.name}</h2><small>{item.edition === 'starter' ? '内置资源' : item.edition === 'full' ? '完整资源' : '自定义资源'} · v{item.version}</small><p>{item.description}</p>
      </section>)}
      {!result.data.installed.some(item => item.edition === 'full') && <section className="panel package-card">
        <div className="card-top"><span className="icon-tile blue"><PackageOpen size={23} /></span><span className="chip neutral">未安装</span></div>
        <h2>完整学习资源</h2><small>独立分发</small><p>取得作者提供的资源包后，可在下方上传安装。</p>
      </section>}</div>
      <div className="resource-actions">
        <section className="panel upload-panel"><PanelTitle title="导入学习资源包" icon={<CloudUpload size={19} />} />
          <p>上传不超过 16 MB 的 ZIP 文件。支持增量升级和重复版本检测。</p>
          <form className="stacked-form" onSubmit={upload}><label className="file-picker"><PackageOpen size={22} /><span>{file?.name || '选择 ZIP 文件'}</span>
            <input ref={input} type="file" accept=".zip,application/zip" required onChange={event => setFile(event.target.files?.[0])} /></label>
            <button className="button primary" disabled={!file || working}><Upload size={16} /> {working ? '正在导入…' : '导入资源包'}</button></form>
        </section>
        <section className="panel upload-panel"><PanelTitle title="导出当前内容" icon={<ArrowDownToLine size={19} />} />
          <form className="stacked-form" onSubmit={sendExport}><div className="form-grid">
            <label className="form-label form-span">资源包名称<input className="field" required maxLength={120} value={name} onChange={event => setName(event.target.value)} /></label>
            <label className="form-label">资源包 ID<input className="field" required pattern={ID_PATTERN} value={identifier} onChange={event => setIdentifier(event.target.value)} /></label>
            <label className="form-label">版本号<input className="field" required pattern={VERSION_PATTERN} value={version} onChange={event => setVersion(event.target.value)} /></label>
          </div><button className="button secondary" disabled={exporting}><ArrowDownToLine size={16} /> {exporting ? '正在导出…' : '下载 ZIP'}</button></form>
        </section>
      </div>
      <section className="panel history-panel"><PanelTitle title="导入记录" icon={<History size={19} />} />
        {result.data.history.length ? <div className="table-scroll"><table><thead><tr><th>资源包</th><th>版本</th><th>状态</th><th>说明</th><th>日期</th></tr></thead>
          <tbody>{result.data.history.map(item => <tr key={item.id}><td>{item.packageId || '—'}</td><td>{item.version || '—'}</td>
            <td><span className={'chip ' + (item.status === 'IMPORTED' ? 'green' : item.status === 'FAILED' ? 'orange' : 'neutral')}>{item.status === 'IMPORTED' ? '已导入' : item.status === 'FAILED' ? '失败' : '跳过'}</span></td>
            <td>{item.message}</td><td>{formatDate(item.createdAt, true)}</td></tr>)}</tbody></table></div> : <Empty title="暂无导入记录" />}
      </section>
    </>}
  </div>
}

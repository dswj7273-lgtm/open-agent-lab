import { AlertCircle, ArrowRight, BookOpen, CodeXml, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Brand() {
  return <span className="brand"><span className="brand-icon" aria-hidden><CodeXml size={21} /></span><strong>open-agent-lab</strong></span>
}

export function PageTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <header className="page-title"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</header>
}

export function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><BookOpen size={21} /></span><p>{title}</p>{action}</div>
}

export function Loading() {
  return <div className="page-loading" role="status"><LoaderCircle className="spin" size={19} /> 正在加载…</div>
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-state" role="alert"><AlertCircle size={18} /><span>{message}</span>{retry && <button className="button secondary small" onClick={retry}>重试</button>}</div>
}

export function PanelTitle({ title, icon, to, action }: { title: string; icon?: ReactNode; to?: string; action?: string }) {
  return <header className="panel-title"><h2>{icon}{title}</h2>{to && <Link to={to} className="text-link">{action || '查看全部'} <ArrowRight size={14} /></Link>}</header>
}

export function formatMinutes(minutes: number) {
  return minutes >= 60 ? Number((minutes / 60).toFixed(1)) + ' 小时' : minutes + ' 分钟'
}

export function formatDate(day: string, long = false) {
  const value = new Date(day.length === 10 ? day + 'T12:00:00' : day)
  return new Intl.DateTimeFormat('zh-CN', long ? { year: 'numeric', month: 'long', day: 'numeric' }
    : { month: 'long', day: 'numeric' }).format(value)
}

export function shiftDay(day: string, days: number) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function localDay() {
  const now = new Date()
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
}

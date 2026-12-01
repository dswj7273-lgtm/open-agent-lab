import { Check, Copy } from 'lucide-react'
import { Children, isValidElement, useEffect, useId, useState, type ReactNode, type Ref } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { Link } from 'react-router-dom'
import 'highlight.js/styles/github.css'
import 'katex/dist/katex.min.css'

function textOf(node: ReactNode): string {
  return Children.toArray(node).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child)
    return isValidElement<{ children?: ReactNode }>(child) ? textOf(child.props.children) : ''
  }).join('')
}

function Diagram({ source }: { source: string }) {
  const id = 'diagram-' + useId().replace(/[^a-zA-Z0-9-]/g, '')
  const [result, setResult] = useState<{ source: string; svg?: string }>()

  useEffect(() => {
    let active = true
    import('mermaid').then(async module => {
      const mermaid = module.default
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true,
        maxTextSize: 20000, maxEdges: 250, htmlLabels: false, flowchart: { htmlLabels: false }, theme: 'neutral' })
      return mermaid.render(id, source)
    }).then(({ svg }) => { if (active) setResult({ source, svg }) }, () => { if (active) setResult({ source }) })
    return () => { active = false }
  }, [id, source])

  if (!result || result.source !== source) return <div className="diagram-placeholder">正在渲染流程图…</div>
  if (!result.svg) return <div className="diagram-placeholder" role="status">此流程图无法渲染。<pre>{source}</pre></div>
  return <div className="diagram" dangerouslySetInnerHTML={{ __html: result.svg }} />
}

function CodeBlock({ children }: { children: ReactNode }) {
  const child = Children.toArray(children)[0]
  const className = isValidElement<{ className?: string }>(child) ? child.props.className || '' : ''
  const language = className.match(/(?:^| )language-([\w+-]+)/)?.[1]
  const source = textOf(children).replace(/\n$/, '')
  const [copied, setCopied] = useState(false)
  if (language === 'mermaid') return <Diagram source={source} />
  async function copy() {
    try {
      await navigator.clipboard.writeText(source)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch { setCopied(false) }
  }
  return <div className="code-block">
    <div className="code-toolbar"><span>{language || 'TEXT'}</span><button type="button" className="icon-button" aria-label={copied ? '已复制' : '复制代码'} onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}</button></div>
    <pre>{children}</pre>
  </div>
}

export function Markdown({ source, containerRef }: { source: string; containerRef?: Ref<HTMLDivElement> }) {
  return <div className="markdown" ref={containerRef}>
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[[rehypeHighlight, { ignoreMissing: true, plainText: ['mermaid'] }], rehypeKatex]}
      urlTransform={(url, key) => key === 'src' && /^(\.\/)?assets\/[a-zA-Z0-9._-]+$/.test(url)
        ? '/api/assets/' + url.split('/').pop() : defaultUrlTransform(url)}
      components={{
        pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
        a: ({ href, children }) => href?.startsWith('/') && !href.startsWith('//') && !href.startsWith('/api/')
          ? <Link to={href}>{children}</Link>
          : <a href={href} target={href?.startsWith('https://') ? '_blank' : undefined} rel="noreferrer">{children}</a>,
        img: ({ src, alt }) => src?.startsWith('/api/assets/') || src?.startsWith('https://')
          ? <img src={src} alt={alt || ''} loading="lazy" referrerPolicy="no-referrer" />
          : <span>{alt || '图片链接不可用'}</span>,
        table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
      }}
    >{source}</ReactMarkdown>
  </div>
}

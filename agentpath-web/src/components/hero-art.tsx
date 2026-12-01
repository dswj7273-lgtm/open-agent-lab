import { useEffect, useRef } from 'react'

// Project a ribbon wound around a torus. Rendering on resize keeps idle pages still.
export function HeroArt() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const surface = canvas.current
    if (!surface) return
    const context = surface.getContext('2d')
    if (!context) return
    function draw() {
      if (!surface || !context) return
      const { width, height } = surface.getBoundingClientRect()
      if (!width || !height) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      surface.width = Math.round(width * ratio)
      surface.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      const scale = Math.min(width / 3.7, height / 3.3)
      const lines: { depth: number; path: Path2D; hue: number }[] = []
      for (let strand = 0; strand < 47; strand++) {
        const offset = (strand / 46 - .5) * 1.65
        for (let section = 0; section < 36; section++) {
          const path = new Path2D()
          let depth = 0
          for (let step = 0; step <= 8; step++) {
            const angle = (section + step / 8) / 36 * Math.PI * 2
            const winding = angle * 3 + offset
            const radius = .97 + .47 * Math.cos(winding)
            const x = radius * Math.cos(2 * angle)
            const y = radius * Math.sin(2 * angle)
            const z = .66 * Math.sin(winding)
            depth = .48 * y + .88 * z
            const py = .88 * y - .48 * z
            const screenX = width / 2 + (x * .95 - py * .31) * scale
            const screenY = height / 2 + (x * .31 + py * .95) * scale
            if (step === 0) path.moveTo(screenX, screenY)
            else path.lineTo(screenX, screenY)
          }
          lines.push({ depth, path, hue: 241 + 23 * Math.sin(section / 36 * Math.PI * 2) })
        }
      }
      context.lineWidth = Math.max(.75, scale / 132)
      context.lineCap = 'round'
      for (const line of lines.sort((a, b) => a.depth - b.depth)) {
        context.strokeStyle = 'hsl(' + line.hue + ' 100% ' + (66 + line.depth * 17) + '%)'
        context.stroke(line.path)
      }
    }
    const observer = new ResizeObserver(draw)
    observer.observe(surface)
    return () => observer.disconnect()
  }, [])
  return <canvas ref={canvas} className="ribbon-art" aria-hidden="true" />
}

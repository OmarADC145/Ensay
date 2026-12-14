import { useEffect, useRef } from 'react'
// A brand illustration. The terrain never serves as a measurement.
export default function Terrain() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current!
    function paint() {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      const ratio = Math.min(2, window.devicePixelRatio || 1.5)
      el.width = w * ratio
      el.height = h * ratio
      const c = el.getContext('2d')!
      c.scale((w * ratio) / 850, (h * ratio) / 240)
      let seed = 1430
      function noise() {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
      }
      const hill = (x: number, center: number, width: number) =>
        Math.exp(-(((x - center) / width) ** 2))
      function point(i: number, j: number) {
        const z = j / 58,
          x = i * 7 + z * 106 - 110
        const high = hill(x, 535 + z * 157, 95 + 75 * z) * (139 * hill(z, 0.28, 0.46))
        const low = hill(x, 275 - z * 60, 105) * 72 * hill(z, 0.31, 0.4)
        const edge = hill(x, 845 + z * 42, 98) * 96 * hill(z, 0.18, 0.65)
        const ridge = hill(x, 395 + 120 * z, 98 + 40 * z) * 73 * hill(z, 0.72, 0.32)
        const y =
          143 +
          z * 123 -
          high -
          low -
          edge -
          ridge +
          12 * Math.sin(0.024 * x - 8 * z) +
          5 * Math.sin(x * 0.044 + z * 10) +
          4 * Math.cos(0.057 * x - z * 6)
        return [x, y] as const
      }
      c.fillStyle = 'rgba(182,246,79,0.52)'
      for (let i = 0; i < 490; i++) {
        const size = noise() * 1.25
        c.fillRect(noise() * 850, noise() * 216, size, size)
      }
      for (let j = 0; j <= 58; j++) {
        const z = j / 58
        c.beginPath()
        for (let i = 0; i <= 140; i++) c.lineTo(...point(i, j))
        c.lineTo(900, 270)
        c.lineTo(-120, 270)
        c.closePath()
        c.fillStyle = '#10140f'
        c.fill()
        const color = c.createLinearGradient(0, 30, 0, 251)
        color.addColorStop(0, '#d6ff7e')
        color.addColorStop(0.53, '#8fda3f')
        color.addColorStop(1, '#41542e')
        c.strokeStyle = color
        c.globalAlpha = 0.67 + 0.25 * Math.sin(z * 7)
        c.lineWidth = 0.86
        c.stroke()
        if (j > 0) {
          c.beginPath()
          for (let i = 0; i < 140; i++) {
            c.moveTo(...point(i, j - 1))
            c.lineTo(...point(i, j))
          }
          c.lineWidth = 0.6
          c.globalAlpha = 0.48
          c.stroke()
        }
        c.globalAlpha = 1
        for (let k = 0; k < 4; k++) {
          const [x, y] = point(Math.floor(noise() * 140), j)
          c.fillStyle = '#d3ff92'
          c.fillRect(x - 1, y - 1, 1.6, 1.6)
        }
      }
      for (const [x, y] of [
        [276, 47],
        [769, 42],
        [419, 128],
        [662, 169],
        [187, 150],
      ]) {
        c.fillStyle = 'rgba(216,255,150,.85)'
        c.fillRect(x - 4, y, 9, 0.9)
        c.fillRect(x, y - 4, 0.9, 9)
      }
    }
    const observer = new ResizeObserver(paint)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return <canvas className="terrain" aria-hidden="true" ref={canvas} />
}

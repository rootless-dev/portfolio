import * as THREE from 'three'

// The laptop's display: a dark code editor with Go being typed in, drawn on
// a canvas and uploaded as the screen's emissive texture. The code is the
// kind of thing on Carlos's screen: an event consumer.

const W = 1536
const H = 998

const SOURCE = `package orders

// Consume drains the queue and applies each event
// exactly once. Failures are logged, never dropped.
func (s *Service) Consume(ctx context.Context, events <-chan Event) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case evt := <-events:
			if err := s.store.Apply(ctx, evt); err != nil {
				s.log.Error().Err(err).Msg("apply failed")
				continue
			}
			s.metrics.Processed.Inc()
		}
	}
}`

const COLORS = {
  background: '#0b0f17',
  sidebar: '#0e1320',
  chrome: '#121826',
  border: '#1b2333',
  text: '#c9d4e5',
  muted: '#5b6880',
  keyword: '#5ea8ff',
  type: '#8fc7ff',
  string: '#a9d9ff',
  comment: '#56637a',
  func: '#e7eefb',
  accent: '#2997ff',
}

const KEYWORDS = new Set(['package', 'func', 'for', 'select', 'case', 'return', 'if', 'continue', 'nil', 'error'])
const TYPES = new Set(['Service', 'Event', 'context', 'Context'])

type Token = { text: string; color: string }

/** A small Go highlighter: enough for one hand-picked snippet. */
function tokenize(line: string): Token[] {
  const comment = line.indexOf('//')
  if (comment >= 0) {
    return [...tokenize(line.slice(0, comment)), { text: line.slice(comment), color: COLORS.comment }]
  }
  const tokens: Token[] = []
  const pattern = /("[^"]*")|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|(.)/g
  for (const match of line.matchAll(pattern)) {
    const [text, str, word] = match
    let color = COLORS.text
    if (str) color = COLORS.string
    else if (word && KEYWORDS.has(word)) color = COLORS.keyword
    else if (word && TYPES.has(word)) color = COLORS.type
    else if (word && line.slice((match.index ?? 0) + text.length).startsWith('(')) color = COLORS.func
    tokens.push({ text, color })
  }
  return tokens
}

const LINES = SOURCE.split('\n').map((line) => line.replace(/\t/g, '    '))
const TOTAL = LINES.reduce((sum, line) => sum + line.length + 1, 0)

/** Characters typed per second, and how long a finished file stays up. */
const TYPING_RATE = 38
const HOLD_SECONDS = 5

export class CodeScreen {
  readonly texture: THREE.CanvasTexture
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private typed = 0
  private clock = 0
  private lastDrawn = -1
  private cursorOn = true

  constructor(options: { animate: boolean }) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = W
    this.canvas.height = H
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('2D canvas unavailable')
    this.ctx = ctx
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    // glTF UVs run top-down; canvas textures default to the opposite.
    this.texture.flipY = false
    this.texture.anisotropy = 8
    // Without motion the file is simply there, complete.
    if (!options.animate) this.typed = TOTAL
    this.draw()
  }

  /** Advances the typing; redraws only when something visible changed. */
  update(dt: number) {
    this.clock += dt
    const cycle = TOTAL / TYPING_RATE + HOLD_SECONDS
    const t = this.clock % cycle
    this.typed = Math.min(TOTAL, Math.floor(t * TYPING_RATE))
    this.cursorOn = Math.floor(this.clock * 2) % 2 === 0
    const signature = this.typed * 2 + (this.cursorOn ? 1 : 0)
    if (signature !== this.lastDrawn) {
      this.lastDrawn = signature
      this.draw()
    }
  }

  private draw() {
    const c = this.ctx
    c.fillStyle = COLORS.background
    c.fillRect(0, 0, W, H)

    // Window chrome: title bar with generic window controls.
    c.fillStyle = COLORS.chrome
    c.fillRect(0, 0, W, 54)
    ;['#ff5f57', '#febc2e', '#28c840'].forEach((color, i) => {
      c.fillStyle = color
      c.beginPath()
      c.arc(32 + i * 26, 27, 8, 0, Math.PI * 2)
      c.fill()
    })
    c.fillStyle = COLORS.muted
    c.font = '500 22px -apple-system, "SF Pro Text", system-ui, sans-serif'
    c.textAlign = 'center'
    c.fillText('orders — consumer.go', W / 2, 35)
    c.textAlign = 'left'

    // Sidebar with the package's files.
    const sidebar = 300
    c.fillStyle = COLORS.sidebar
    c.fillRect(0, 54, sidebar, H - 54 - 40)
    c.font = '500 21px -apple-system, "SF Pro Text", system-ui, sans-serif'
    const files = ['orders', 'consumer.go', 'consumer_test.go', 'store.go', 'metrics.go', 'service.go']
    files.forEach((name, i) => {
      const y = 104 + i * 40
      const active = name === 'consumer.go'
      if (active) {
        c.fillStyle = 'rgba(41, 151, 255, 0.16)'
        c.fillRect(12, y - 28, sidebar - 24, 38)
      }
      c.fillStyle = i === 0 ? COLORS.text : active ? COLORS.func : COLORS.muted
      c.fillText(i === 0 ? `▾ ${name}` : name, i === 0 ? 28 : 52, y)
    })

    // Tab bar.
    c.fillStyle = COLORS.chrome
    c.fillRect(sidebar, 54, W - sidebar, 50)
    c.fillStyle = COLORS.background
    c.fillRect(sidebar, 54, 220, 50)
    c.fillStyle = COLORS.accent
    c.fillRect(sidebar, 54, 220, 3)
    c.fillStyle = COLORS.func
    c.font = '500 21px -apple-system, "SF Pro Text", system-ui, sans-serif'
    c.fillText('consumer.go', sidebar + 26, 87)

    // Code, typed up to this.typed characters.
    const left = sidebar + 90
    const lineHeight = 41
    const top = 160
    c.font = '400 24px "SF Mono", Menlo, Monaco, Consolas, monospace'
    const charW = c.measureText('M').width
    let remaining = this.typed
    let cursor: [number, number] | null = null
    LINES.forEach((line, row) => {
      const y = top + row * lineHeight
      c.fillStyle = COLORS.muted
      c.textAlign = 'right'
      c.fillText(String(row + 1), left - 34, y)
      c.textAlign = 'left'
      if (remaining <= 0) return
      const visible = Math.min(line.length, remaining)
      let x = left
      let budget = visible
      for (const token of tokenize(line)) {
        if (budget <= 0) break
        const text = token.text.slice(0, budget)
        c.fillStyle = token.color
        c.fillText(text, x, y)
        x += text.length * charW
        budget -= text.length
      }
      if (remaining <= line.length) cursor = [left + visible * charW, y]
      remaining -= line.length + 1
    })
    if (!cursor && this.typed >= TOTAL) {
      const last = LINES.length - 1
      cursor = [left + LINES[last].length * charW, top + last * lineHeight]
    }
    if (cursor && this.cursorOn) {
      c.fillStyle = COLORS.accent
      c.fillRect(cursor[0] + 2, cursor[1] - 26, 3, 32)
    }

    // Status bar.
    c.fillStyle = COLORS.chrome
    c.fillRect(0, H - 40, W, 40)
    c.fillStyle = COLORS.muted
    c.font = '500 19px -apple-system, "SF Pro Text", system-ui, sans-serif'
    c.fillText('main   Go 1.26   UTF-8', 28, H - 13)
    c.fillStyle = COLORS.accent
    c.textAlign = 'right'
    c.fillText('go test ./...  ok', W - 28, H - 13)
    c.textAlign = 'left'

    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}

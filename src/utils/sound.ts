/* ==================================================================
 * 纯 Web Audio 合成音效 · 零外部音频文件
 *
 * Chrome 的自动播放策略：AudioContext 只能在首次用户手势里创建/恢复，
 * 否则控制台会出现 "The AudioContext was not allowed to start" 警告。
 * 因此本模块把「创建」与「播放」严格分开：
 *   - bindAudioUnlock() 在 pointerdown / keydown 上创建并 resume；
 *   - 所有 play*() 在 ctx 未 running 时直接静默返回，绝不主动创建。
 * ================================================================== */

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
let muted = false
let bound = false

function getAudioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

/** 只在用户手势内调用。 */
function createContext(): AudioContext | null {
  const Ctor = getAudioCtor()
  if (!Ctor) return null
  try {
    if (!ctx) {
      ctx = new Ctor()
      master = ctx.createGain()
      master.gain.value = 0.9
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    return ctx
  } catch {
    return null
  }
}

/** 绑定一次性手势以激活音频，返回解绑函数。App 挂载时调用一次。 */
export function bindAudioUnlock(): () => void {
  if (!getAudioCtor() || bound) return () => undefined
  bound = true

  const unlock = () => {
    const ac = createContext()
    if (ac && ac.state === 'running') detach()
  }
  const detach = () => {
    window.removeEventListener('pointerdown', unlock, true)
    window.removeEventListener('touchend', unlock, true)
    window.removeEventListener('click', unlock, true)
    window.removeEventListener('keydown', unlock, true)
  }

  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('touchend', unlock, true)
  window.addEventListener('click', unlock, true)
  window.addEventListener('keydown', unlock, true)
  return detach
}

export function setMuted(value: boolean): void {
  muted = value
}

export function isMuted(): boolean {
  return muted
}

function ready(): AudioContext | null {
  if (muted || !ctx || ctx.state !== 'running' || !master) return null
  return ctx
}

function getNoise(ac: AudioContext): AudioBuffer {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ac.sampleRate) {
    const length = Math.floor(ac.sampleRate * 0.6)
    noiseBuffer = ac.createBuffer(1, length, ac.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  }
  return noiseBuffer
}

interface ToneSpec {
  type?: OscillatorType
  from: number
  to?: number
  dur: number
  gain?: number
  at?: number
  attack?: number
}

function tone(ac: AudioContext, spec: ToneSpec): void {
  if (!master) return
  const t0 = ac.currentTime + (spec.at ?? 0)
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = spec.type ?? 'sine'
  osc.frequency.setValueAtTime(spec.from, t0)
  if (spec.to && spec.to !== spec.from) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.to), t0 + spec.dur)
  }
  const peak = spec.gain ?? 0.05
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + (spec.attack ?? 0.008))
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur)
  osc.connect(g).connect(master)
  osc.start(t0)
  osc.stop(t0 + spec.dur + 0.02)
}

interface NoiseSpec {
  dur: number
  gain?: number
  at?: number
  filter?: BiquadFilterType
  freq?: number
  freqTo?: number
  q?: number
}

function noise(ac: AudioContext, spec: NoiseSpec): void {
  if (!master) return
  const t0 = ac.currentTime + (spec.at ?? 0)
  const src = ac.createBufferSource()
  src.buffer = getNoise(ac)
  src.loop = true

  const filter = ac.createBiquadFilter()
  filter.type = spec.filter ?? 'bandpass'
  filter.Q.value = spec.q ?? 1
  filter.frequency.setValueAtTime(spec.freq ?? 1200, t0)
  if (spec.freqTo) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqTo), t0 + spec.dur)
  }

  const g = ac.createGain()
  const peak = spec.gain ?? 0.05
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + spec.dur)

  src.connect(filter).connect(g).connect(master)
  src.start(t0)
  src.stop(t0 + spec.dur + 0.02)
}

/* ------------------------------------------------------------------ *
 * 六个场景音效
 * ------------------------------------------------------------------ */

/** 清脆点击 */
export function playClick(): void {
  const ac = ready()
  if (!ac) return
  tone(ac, { type: 'triangle', from: 880, to: 1420, dur: 0.06, gain: 0.05 })
  tone(ac, { type: 'sine', from: 1980, dur: 0.035, gain: 0.022, at: 0.01 })
}

/** 刺耳误触 / 拒绝 */
export function playError(): void {
  const ac = ready()
  if (!ac) return
  tone(ac, { type: 'sawtooth', from: 196, to: 88, dur: 0.24, gain: 0.07 })
  tone(ac, { type: 'square', from: 207, to: 92, dur: 0.22, gain: 0.04, at: 0.01 })
  noise(ac, { dur: 0.1, gain: 0.03, filter: 'highpass', freq: 900 })
}

/** 焦虑倒计时滴答 */
export function playTick(): void {
  const ac = ready()
  if (!ac) return
  tone(ac, { type: 'square', from: 1500, dur: 0.028, gain: 0.03 })
}

/** 白噪声电流故障 */
export function playGlitch(): void {
  const ac = ready()
  if (!ac) return
  noise(ac, { dur: 0.36, gain: 0.09, filter: 'bandpass', freq: 320, freqTo: 4800, q: 6 })
  tone(ac, { type: 'sawtooth', from: 320, to: 48, dur: 0.34, gain: 0.05 })
  tone(ac, { type: 'square', from: 62, dur: 0.18, gain: 0.035, at: 0.2 })
}

/** 清脆机械锁定音 */
export function playUnlock(): void {
  const ac = ready()
  if (!ac) return
  noise(ac, { dur: 0.022, gain: 0.07, filter: 'highpass', freq: 2400 })
  noise(ac, { dur: 0.03, gain: 0.06, filter: 'highpass', freq: 1800, at: 0.075 })
  tone(ac, { type: 'triangle', from: 420, to: 1040, dur: 0.1, gain: 0.05, at: 0.09 })
  tone(ac, { type: 'sine', from: 1560, dur: 0.06, gain: 0.025, at: 0.17 })
}

/** 温暖治愈和弦（Cmaj7），纯净无障碍模式与安静过渡屏使用 */
export function playHarmony(): void {
  const ac = ready()
  if (!ac || !master) return
  const t0 = ac.currentTime
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1400
  lp.connect(master)

  for (const freq of [261.63, 329.63, 392.0, 493.88]) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.1)
    osc.connect(g).connect(lp)
    osc.start(t0)
    osc.stop(t0 + 2.2)
  }
}

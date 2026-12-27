const KEY = 'sound'
let ctx: AudioContext | null = null
let out: AudioNode | null = null
let hiss: AudioBuffer | null = null

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
}

/** 소리는 누른 순간에만 켤 수 있으므로 완료를 누를 때 준비한다 */
function ready(): AudioContext | null {
  if (!soundOn()) return null
  try {
    if (!ctx) {
      ctx = new AudioContext()
      const limiter = ctx.createDynamicsCompressor()
      const master = ctx.createGain()
      master.gain.value = 0.5
      master.connect(limiter).connect(ctx.destination)
      out = master
      hiss = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate)
      const d = hiss.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3
    }
    void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** 도(C) 5음계. 몇 번째 음이든 서로 어울린다 */
const SCALE = [0, 2, 4, 7, 9]
export const pitch = (step: number) => 523.25 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12)

/** 나무 도미노가 부딪히는 소리 */
function clack(c: AudioContext, at: number, freq: number, vol: number) {
  if (!out || !hiss) return
  const n = c.createBufferSource()
  n.buffer = hiss
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 2400
  const ng = c.createGain()
  ng.gain.value = vol * 0.9
  n.connect(band).connect(ng).connect(out)
  n.start(at)
  tone(c, at, freq, vol, 0.09, 'triangle')
}

function tone(c: AudioContext, at: number, freq: number, vol: number, len: number, type: OscillatorType = 'sine') {
  if (!out) return
  const o = c.createOscillator()
  o.type = type
  o.frequency.value = freq
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(vol, at + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + len + 0.02)
}

/** 마림바처럼 배음을 얹은 음 */
function bell(c: AudioContext, at: number, freq: number, vol: number, len: number) {
  tone(c, at, freq, vol, len)
  tone(c, at, freq * 2, vol * 0.35, len * 0.6)
  tone(c, at, freq * 3.9, vol * 0.12, len * 0.25)
}

/** 도미노가 넘어지는 시각(초)마다 딱 소리를 내고 마지막에 맑은 음으로 끝낸다. 오늘 해낸 개수만큼 음이 올라간다 */
export function playTopple(times: number[], step: number) {
  const c = ready()
  if (!c) return
  const t = c.currentTime + 0.02
  times.forEach((x, i) => clack(c, t + x, pitch(Math.min(step, 9)) * (0.5 + 0.05 * i), 0.22))
  bell(c, t + (times.at(-1) ?? 0) + 0.05, pitch(Math.min(step, 9)), 0.4, 0.55)
}

export function playAttend() {
  const c = ready()
  if (!c) return
  const t = c.currentTime + 0.05
  ;[0, 2, 3, 5].forEach((s, i) => bell(c, t + i * 0.11, pitch(s), 0.34, 0.5 + i * 0.15))
  ;[5, 7, 8].forEach((s) => bell(c, t + 0.5, pitch(s), 0.2, 1.4))
}

export function playFinale(times: number[]) {
  const c = ready()
  if (!c) return
  const t = c.currentTime + 0.02
  times.forEach((x, i) => {
    clack(c, t + x, 220 + i * 22, 0.2)
    if (i % 3 === 0) bell(c, t + x, pitch(Math.floor(i / 3)), 0.14, 0.3)
  })
  const end = t + (times.at(-1) ?? 0) + 0.12
  ;[0, 2, 3, 5, 7].forEach((s, i) => bell(c, end + i * 0.035, pitch(s), 0.26, 1.8))
}

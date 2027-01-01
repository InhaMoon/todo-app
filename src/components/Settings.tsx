import { useState } from 'react'
import { useDialog } from '../hooks/useDialog'
import { APK_URL, APK_VERSION } from '../lib/apk'
import { sendReset } from '../lib/password'
import { setSound, soundOn } from '../lib/sound'
import { signOut } from '../lib/supabase'
import { clearCache } from '../lib/cache'
import { clearOutbox, flushOutbox } from '../lib/outbox'
import { THEMES, applyTheme, loadTheme } from '../lib/theme'
import { IconChevronRight } from './Icons'

interface Props {
  email: string
  dayStartHour: number
  onDayStart: (hour: number) => void
  onGuide: () => void
  onClose: () => void
}

export default function Settings({ email, dayStartHour, onDayStart, onGuide, onClose }: Props) {
  const box = useDialog<HTMLDivElement>()
  const [sound, setSoundState] = useState(soundOn)
  const [theme, setTheme] = useState(loadTheme)
  const [mail, setMail] = useState<'idle' | 'busy' | 'sent' | { error: string }>('idle')
  /** 로그아웃하면 잃는 변경 수 */
  const [unsent, setUnsent] = useState(0)
  const [leaving, setLeaving] = useState(false)

  async function leave() {
    setLeaving(true)
    const left = unsent ? 0 : await flushOutbox(3000)
    if (left) {
      setUnsent(left)
      setLeaving(false)
      return
    }
    clearOutbox()
    clearCache()
    await signOut()
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-label="설정"
        onClick={(e) => e.stopPropagation()}
        className="outline-none w-full max-w-sm space-y-4 rounded-2xl bg-card p-5 text-sm shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">설정</h2>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-sub hover:bg-paper">
            닫기
          </button>
        </div>
        <div className="text-sub">{email}</div>
        <label className="flex items-center justify-between gap-2">
          하루 시작 시각
          <select
            value={dayStartHour}
            onChange={(e) => onDayStart(Number(e.target.value))}
            className="rounded border border-line bg-paper px-2 py-1.5"
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-2">
          효과음
          <input
            type="checkbox"
            checked={sound}
            onChange={(e) => {
              setSound(e.target.checked)
              setSoundState(e.target.checked)
            }}
            className="h-5 w-5 accent-accent"
          />
        </label>
        <div className="space-y-2">
          <p>테마</p>
          <div className="grid grid-cols-5 gap-1.5">
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  applyTheme(t.id)
                  setTheme(t.id)
                }}
                aria-pressed={theme === t.id}
                className={`rounded-xl border-2 p-1.5 text-xs ${
                  theme === t.id ? 'border-accent font-bold' : 'border-line text-sub hover:text-ink'
                }`}
              >
                <span
                  className="mb-1 flex h-9 items-center justify-center gap-1 rounded-lg border border-line"
                  style={{ background: t.swatch[0] }}
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[1] }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: t.swatch[2] }} />
                </span>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={onGuide}
          className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2.5 font-semibold hover:bg-paper"
        >
          사용법
          <IconChevronRight />
        </button>
        <a
          href={APK_URL}
          className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2.5 hover:bg-paper"
        >
          <span>
            안드로이드 위젯 앱 받기 <span className="text-xs text-sub">{APK_VERSION}</span>
          </span>
          <IconChevronRight />
        </a>
        <div className="space-y-1.5">
          <button
            disabled={mail === 'busy' || mail === 'sent'}
            onClick={() => {
              setMail('busy')
              void sendReset(email).then((error) => setMail(error ? { error } : 'sent'))
            }}
            className="flex w-full items-center justify-between rounded-xl border border-line px-3 py-2.5 hover:bg-paper disabled:opacity-60"
          >
            비밀번호 재설정 메일 받기
            <IconChevronRight />
          </button>
          {mail === 'sent' && (
            <p className="text-xs text-accent">{email} 로 보냈습니다. 메일의 링크를 누르면 새 비밀번호를 정합니다.</p>
          )}
          {typeof mail === 'object' && <p className="text-xs text-warn">{mail.error}</p>}
        </div>
        {unsent > 0 && (
          <p role="alert" className="text-xs text-warn">
            아직 저장하지 못한 변경이 {unsent}개 있습니다. 지금 로그아웃하면 사라집니다.
          </p>
        )}
        <button disabled={leaving} onClick={() => void leave()} className="text-danger disabled:opacity-60">
          {leaving ? '저장 확인 중' : unsent > 0 ? '그래도 로그아웃' : '로그아웃'}
        </button>
      </div>
    </div>
  )
}

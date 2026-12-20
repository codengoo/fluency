import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRightIcon, FlameIcon, MinusIcon, PlayIcon, PlusIcon, RotateCcwIcon, SettingsIcon, TimerIcon, TrophyIcon, ZapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog'
import { shuffle } from '@/lib/flashcard'
import { DAKUON, GOJUON, kanaRomaji, speakJa, toKatakana } from '@/lib/japanese'
import { cn } from '@/lib/utils'
import type { Script } from './kana-view'

// Quiz nhận mặt chữ kana. Chọn hàng + số câu + kiểu câu hỏi, rồi làm lần lượt:
// - "Chữ → romaji": hiện chữ, chọn cách phiên âm đúng (1 trong 4).
// - "Romaji → chữ": hiện phiên âm, chọn chữ đúng (1 trong 4).
// Chế độ tính giờ: mỗi câu có giới hạn thời gian, trả lời càng nhanh càng nhiều điểm (20–100), đúng liên tiếp có thưởng combo;
// hết giờ tính là sai. Kỷ lục lưu theo máy cho từng bộ lựa chọn.
// Phím tắt: 1–4 chọn đáp án, Enter sang câu tiếp.

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  script: Script
}

type Mode = 'mix' | 'toRomaji' | 'toKana'
type Kind = 'toRomaji' | 'toKana'

interface Row {
  id: string
  /** Hiragana trong hàng (không có ô trống). */
  chars: string[]
  dakuon: boolean
}

// Hàng わ・を・ん gộp làm một (ん đứng riêng chỉ có 1 chữ).
const ROWS: Row[] = [
  ...GOJUON.slice(0, 9).map((r) => ({ id: r[0], chars: r.filter(Boolean), dakuon: false })),
  { id: 'わ', chars: ['わ', 'を', 'ん'], dakuon: false },
  ...DAKUON.map((r) => ({ id: r[0], chars: r.filter(Boolean), dakuon: true })),
]

const ALL_CHARS = ROWS.flatMap((r) => r.chars)
const COUNTS = [10, 20, 30, 0] as const // 0 = mỗi chữ một câu
/** Giá trị của nút "Tự chọn" trong hàng số câu (số thật nằm ở pref.custom). */
const CUSTOM = -1
const MAX_COUNT = 200
const clampCount = (n: number) => Math.min(MAX_COUNT, Math.max(1, Math.round(n) || 1))
const TIMERS = [0, 3, 5, 8] as const // giây mỗi câu; 0 = không tính giờ
const PREF_KEY = 'fluency:kana-quiz'
const BEST_KEY = 'fluency:kana-quiz-best'
/** Giá trị picked khi hết giờ mà chưa chọn. */
const TIMEOUT = '__timeout__'

/** count: 10/20/30, 0 = mỗi chữ một câu. useCustom: dùng số tự nhập (custom) thay cho count. */
type Pref = { rows: string[]; count: number; custom: number; useCustom: boolean; mode: Mode; timer: number }

/**
 * Điểm một câu đúng: 100 nếu trả lời ngay, giảm dần còn 20 khi sát giờ; nhân thưởng combo +10% mỗi câu đúng liên tiếp
 * (tối đa ×2 từ câu đúng thứ 11 liên tiếp).
 */
export function pointsFor(ms: number, limitMs: number, streak: number) {
  const speed = Math.max(0, Math.min(1, 1 - ms / limitMs))
  const base = 20 + 80 * speed
  return Math.round(base * comboMult(streak))
}
const comboMult = (streak: number) => 1 + 0.1 * Math.min(Math.max(streak - 1, 0), 10)

function readBest(key: string) {
  try {
    return (JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>)[key] ?? 0
  } catch {
    return 0
  }
}
function saveBest(key: string, points: number) {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, number>
    all[key] = points
    localStorage.setItem(BEST_KEY, JSON.stringify(all))
  } catch {}
}

function readPref(): Pref {
  const fallback: Pref = { rows: ['あ', 'か', 'さ'], count: 10, custom: 15, useCustom: false, mode: 'mix', timer: 0 }
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<Pref>
    const rows = (p.rows ?? []).filter((id) => ROWS.some((r) => r.id === id))
    return {
      rows: rows.length ? rows : fallback.rows,
      count: COUNTS.includes(p.count as never) ? p.count! : fallback.count,
      useCustom: p.useCustom === true,
      custom: typeof p.custom === 'number' && p.custom > 0 ? clampCount(p.custom) : fallback.custom,
      mode: p.mode === 'toRomaji' || p.mode === 'toKana' ? p.mode : 'mix',
      timer: TIMERS.includes(p.timer as never) ? p.timer! : 0,
    }
  } catch {
    return fallback
  }
}

interface Question {
  /** Hiragana của đáp án (đổi sang katakana khi hiện nếu cần). */
  answer: string
  kind: Kind
  /** 4 lựa chọn (hiragana), đã xáo. */
  options: string[]
}

/** 3 đáp án nhiễu: ưu tiên chữ trong các hàng đang chọn, thiếu thì lấy cả bảng. Không trùng phiên âm (じ / ぢ cùng là ji). */
function makeOptions(answer: string, pool: string[]) {
  const seen = new Set([kanaRomaji(answer)])
  const picked: string[] = []
  for (const list of [shuffle(pool), shuffle(ALL_CHARS)]) {
    for (const c of list) {
      if (picked.length >= 3) break
      const r = kanaRomaji(c)
      if (seen.has(r)) continue
      seen.add(r)
      picked.push(c)
    }
  }
  return shuffle([answer, ...picked])
}

function makeQuiz(pool: string[], count: number, mode: Mode): Question[] {
  const n = count || pool.length
  const order: string[] = []
  // Đủ số câu thì lặp lại bảng đã xáo; tránh hai câu liền nhau cùng một chữ.
  while (order.length < n) {
    const round = shuffle(pool)
    if (order.length && round[0] === order[order.length - 1] && round.length > 1) round.push(round.shift()!)
    order.push(...round)
  }
  return order.slice(0, n).map((answer): Question => ({
    answer,
    kind: mode === 'mix' ? (Math.random() < 0.5 ? 'toRomaji' : 'toKana') : mode,
    options: makeOptions(answer, pool),
  }))
}

export default function KanaQuiz({ open, onOpenChange, script }: Props) {
  const [pref, setPref] = useState(readPref)
  const [quiz, setQuiz] = useState<Question[] | null>(null)
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState<string | null>(null)
  const [wrong, setWrong] = useState<string[]>([])
  const [score, setScore] = useState(0)
  // Chế độ tính giờ.
  const [timer, setTimer] = useState(0) // giây mỗi câu của lượt đang làm (chốt lúc bắt đầu)
  const [points, setPoints] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [times, setTimes] = useState<number[]>([]) // thời gian trả lời các câu đúng (ms)
  const [gain, setGain] = useState<{ points: number; ms: number; streak: number } | null>(null)
  // Kỷ lục: khóa theo bộ lựa chọn; null = lượt luyện chữ sai (không tính kỷ lục).
  const [record, setRecord] = useState<{ key: string; prev: number } | null>(null)
  const shownAt = useRef(0)
  const pickedRef = useRef<string | null>(null)
  const autoNext = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = (c: string) => (script === 'kata' ? toKatakana(c) : c)
  const pool = useMemo(() => ROWS.filter((r) => pref.rows.includes(r.id)).flatMap((r) => r.chars), [pref.rows])

  // Mỗi lần mở: về màn chọn.
  useEffect(() => {
    if (open) {
      setPref(readPref())
      setQuiz(null)
    }
  }, [open])

  const update = (patch: Partial<Pref>) => {
    const next = { ...pref, ...patch }
    setPref(next)
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(next))
    } catch {}
  }

  const start = (chars = pool, count = pref.useCustom ? pref.custom : pref.count, practice = false) => {
    if (!chars.length) return
    const list = makeQuiz(chars, count, pref.mode)
    clearTimeout(autoNext.current)
    setQuiz(list)
    setQi(0)
    setPicked(null)
    pickedRef.current = null
    setWrong([])
    setScore(0)
    setTimer(pref.timer)
    setPoints(0)
    setStreak(0)
    setBestStreak(0)
    setTimes([])
    setGain(null)
    const key = [script, pref.mode, pref.timer, list.length, [...pref.rows].sort().join('')].join('|')
    setRecord(pref.timer && !practice ? { key, prev: readBest(key) } : null)
  }

  const q = quiz && qi < quiz.length ? quiz[qi] : null
  const done = Boolean(quiz && !q)

  const timed = timer > 0

  const choose = (c: string) => {
    if (!q || pickedRef.current) return
    pickedRef.current = c
    setPicked(c)
    const ms = performance.now() - shownAt.current
    if (c === q.answer) {
      setScore((s) => s + 1)
      if (timed) {
        const st = streak + 1
        const pts = pointsFor(ms, timer * 1000, st)
        setStreak(st)
        setBestStreak((b) => Math.max(b, st))
        setPoints((p) => p + pts)
        setTimes((t) => [...t, ms])
        setGain({ points: pts, ms, streak: st })
        // Đúng thì tự sang câu tiếp cho nhịp nhanh; sai thì dừng lại để xem đáp án.
        autoNext.current = setTimeout(() => next(), 750)
      }
    } else {
      setWrong((w) => (w.includes(q.answer) ? w : [...w, q.answer]))
      setStreak(0)
      setGain(null)
    }
    speakJa(show(q.answer))
  }
  const next = () => {
    if (!pickedRef.current) return
    clearTimeout(autoNext.current)
    pickedRef.current = null
    setPicked(null)
    setGain(null)
    setQi((i) => i + 1)
  }

  // Mỗi câu mới: bấm giờ; chế độ tính giờ thì hết giờ chưa chọn = sai.
  useEffect(() => {
    if (!open || !q) return
    shownAt.current = performance.now()
    if (!timed) return
    const answer = q.answer
    const t = setTimeout(() => {
      if (pickedRef.current) return
      pickedRef.current = TIMEOUT
      setPicked(TIMEOUT)
      setStreak(0)
      setGain(null)
      setWrong((w) => (w.includes(answer) ? w : [...w, answer]))
      speakJa(show(answer))
    }, timer * 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quiz, qi, timed, timer])

  useEffect(() => () => clearTimeout(autoNext.current), [])

  // Hết lượt (tính giờ): lưu kỷ lục nếu vượt.
  useEffect(() => {
    if (done && record && points > record.prev) saveBest(record.key, points)
  }, [done, record, points])

  useEffect(() => {
    if (!open || !q) return
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (n >= 1 && n <= 4) choose(q.options[n - 1])
      else if (e.key === 'Enter' && picked) {
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const toggleRow = (id: string) => update({ rows: pref.rows.includes(id) ? pref.rows.filter((r) => r !== id) : [...pref.rows, id] })
  const basicIds = ROWS.filter((r) => !r.dakuon).map((r) => r.id)
  const dakuonIds = ROWS.filter((r) => r.dakuon).map((r) => r.id)
  const setGroup = (ids: string[], on: boolean) => update({ rows: on ? [...new Set([...pref.rows, ...ids])] : pref.rows.filter((r) => !ids.includes(r)) })
  const label = script === 'kata' ? 'katakana' : 'hiragana'

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="sm:max-w-md">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            Quiz {label}
            {quiz && !done && (
              <span className="ml-2 font-normal text-muted-foreground tabular-nums">
                {qi + 1}/{quiz.length}
              </span>
            )}
            {quiz && !done && timed && (
              <span className="float-right mr-8 inline-flex items-center gap-1 text-brand tabular-nums sm:mr-6">
                <ZapIcon className="size-4" />
                {points}
              </span>
            )}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {quiz ? 'Chọn 1 trong 4 đáp án. Phím 1–4 để chọn, Enter sang câu tiếp.' : 'Chọn hàng chữ, số câu và kiểu câu hỏi.'}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <ResponsiveDialogBody className="pb-4">
          {!quiz ? (
            <div className="space-y-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium">Hàng chữ</p>
                  <span className="text-xs text-muted-foreground">{pool.length} chữ</span>
                </div>
                <GroupHeader label="Âm cơ bản" ids={basicIds} selected={pref.rows} onSet={setGroup} />
                <div className="mb-3 grid grid-cols-5 gap-1.5">
                  {ROWS.filter((r) => !r.dakuon).map((r) => (
                    <RowChip key={r.id} row={r} on={pref.rows.includes(r.id)} show={show} onClick={() => toggleRow(r.id)} />
                  ))}
                </div>
                <GroupHeader label="Âm đục · bán đục" ids={dakuonIds} selected={pref.rows} onSet={setGroup} />
                <div className="grid grid-cols-5 gap-1.5">
                  {ROWS.filter((r) => r.dakuon).map((r) => (
                    <RowChip key={r.id} row={r} on={pref.rows.includes(r.id)} show={show} onClick={() => toggleRow(r.id)} />
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium">Số câu hỏi</p>
                <Segmented
                  value={pref.useCustom ? CUSTOM : pref.count}
                  onChange={(c) => update(c === CUSTOM ? { useCustom: true } : { count: c, useCustom: false })}
                  options={[...COUNTS.map((c) => [c, c ? String(c) : 'Tất cả'] as const), [CUSTOM, 'Tự chọn'] as const]}
                />
                {pref.useCustom && <CountInput value={pref.custom} onChange={(custom) => update({ custom })} />}
              </div>

              <div>
                <p className="mb-2 text-sm font-medium">Kiểu câu hỏi</p>
                <Segmented
                  value={pref.mode}
                  onChange={(mode) => update({ mode })}
                  options={[
                    ['mix', 'Trộn'],
                    ['toRomaji', 'Chữ → âm'],
                    ['toKana', 'Âm → chữ'],
                  ]}
                />
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                  <TimerIcon className="size-4" /> Thời gian mỗi câu
                </p>
                <Segmented value={pref.timer} onChange={(timer) => update({ timer })} options={TIMERS.map((t) => [t, t ? `${t} giây` : 'Không'] as const)} />
                {pref.timer > 0 && (
                  <p className="mt-1.5 text-xs text-muted-foreground">Trả lời càng nhanh càng nhiều điểm (20–100), đúng liên tiếp được thưởng combo. Hết giờ tính là sai.</p>
                )}
              </div>
            </div>
          ) : q ? (
            <div key={qi} className="animate-tab-in">
              <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(qi / quiz.length) * 100}%` }} />
              </div>
              {timed && (
                <div className="mb-3 flex items-center gap-2">
                  <TimerIcon className="size-4 shrink-0 text-muted-foreground" />
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full origin-left rounded-full"
                      style={{ animation: `kana-timer ${timer}s linear forwards`, animationPlayState: picked ? 'paused' : 'running' }}
                    />
                  </div>
                  <span className={cn('inline-flex w-12 items-center justify-end gap-0.5 text-sm font-semibold tabular-nums', streak >= 2 ? 'text-orange-500' : 'text-transparent')}>
                    <FlameIcon className="size-4" />×{streak}
                  </span>
                </div>
              )}
              <p className="mb-1 text-center text-sm text-muted-foreground">{q.kind === 'toRomaji' ? 'Chữ này đọc là gì?' : 'Chữ nào đọc là…'}</p>
              <div className="mb-5 flex h-36 items-center justify-center rounded-2xl bg-card ring-1 ring-border">
                {q.kind === 'toRomaji' ? (
                  <span lang="ja" className="font-jp text-8xl leading-none">
                    {show(q.answer)}
                  </span>
                ) : (
                  <span className="text-6xl font-semibold tracking-wide">{kanaRomaji(q.answer)}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {q.options.map((o, i) => {
                  const state = !picked ? 'idle' : o === q.answer ? 'correct' : o === picked ? 'wrong' : 'dim'
                  return (
                    <button
                      key={o}
                      type="button"
                      onClick={() => choose(o)}
                      disabled={Boolean(picked)}
                      className={cn(
                        'relative flex min-h-20 items-center justify-center rounded-2xl px-3 py-3 ring-1 transition-colors',
                        state === 'idle' && 'bg-card ring-border hover:bg-muted active:scale-[0.98]',
                        state === 'correct' && 'bg-emerald-500/15 text-emerald-700 ring-2 ring-emerald-500 dark:text-emerald-300',
                        state === 'wrong' && 'bg-red-500/15 text-red-700 ring-2 ring-red-500 dark:text-red-300',
                        state === 'dim' && 'bg-card opacity-50 ring-border',
                      )}
                    >
                      <span className="absolute top-1.5 left-2.5 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                      {q.kind === 'toRomaji' ? (
                        <span className="text-2xl font-semibold">{kanaRomaji(o)}</span>
                      ) : (
                        <span lang="ja" className="font-jp text-4xl">
                          {show(o)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
              <p className={cn('mt-3 h-5 text-center text-sm font-medium', picked === q.answer ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
                {picked &&
                  (picked === q.answer
                    ? gain
                      ? `✓ +${gain.points} · ${(gain.ms / 1000).toFixed(1)}s${gain.streak >= 2 ? ` · combo ×${gain.streak}` : ''}`
                      : '✓ Chính xác'
                    : `${picked === TIMEOUT ? '⏰ Hết giờ!' : '✗'} Đáp án: ${show(q.answer)} = ${kanaRomaji(q.answer)}`)}
              </p>
            </div>
          ) : (
            <div className="animate-tab-in flex flex-col items-center gap-2 py-4 text-center">
              {timed ? (
                <>
                  <span className="inline-flex items-center gap-2 text-5xl font-bold text-brand tabular-nums">
                    <ZapIcon className="size-9" />
                    {points}
                  </span>
                  {record && points > record.prev ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-sm font-semibold text-amber-600 dark:text-amber-400">
                      <TrophyIcon className="size-4" /> Kỷ lục mới!{record.prev > 0 && ` (cũ: ${record.prev})`}
                    </span>
                  ) : (
                    record && record.prev > 0 && <span className="text-sm text-muted-foreground">Kỷ lục: {record.prev}</span>
                  )}
                  <div className="mt-1 grid w-full grid-cols-3 gap-2 text-sm">
                    <Stat label="Đúng" value={`${score}/${quiz.length}`} />
                    <Stat label="TB mỗi câu" value={times.length ? `${(times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1)}s` : '—'} />
                    <Stat label="Combo dài nhất" value={`×${bestStreak}`} />
                  </div>
                </>
              ) : (
                <span className="text-5xl font-bold text-brand tabular-nums">
                  {score}/{quiz.length}
                </span>
              )}
              <p className="text-lg font-semibold">{score === quiz.length ? 'Hoàn hảo! 完璧' : score >= quiz.length * 0.8 ? 'Tốt lắm!' : 'Luyện thêm chút nữa nhé'}</p>
              {wrong.length > 0 && (
                <div className="mt-3 w-full text-left">
                  <p className="mb-1.5 text-sm text-muted-foreground">Chữ còn nhầm:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {wrong.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => speakJa(show(c))}
                        className="flex min-w-14 flex-col items-center rounded-xl bg-card px-2 py-1.5 ring-1 ring-border hover:bg-muted"
                      >
                        <span lang="ja" className="font-jp text-2xl leading-tight">
                          {show(c)}
                        </span>
                        <span className="text-xs text-muted-foreground">{kanaRomaji(c)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </ResponsiveDialogBody>

        <ResponsiveDialogFooter>
          {!quiz ? (
            <Button variant="brand" size="lg" className="h-12" onClick={() => start()} disabled={pool.length === 0}>
              <PlayIcon /> {pool.length ? 'Bắt đầu' : 'Chọn ít nhất 1 hàng'}
            </Button>
          ) : q ? (
            <Button variant={picked ? 'brand' : 'secondary'} size="lg" className="h-12" disabled={!picked} onClick={next}>
              {picked ? (qi + 1 < quiz.length ? 'Câu tiếp' : 'Xem kết quả') : 'Chọn một đáp án'} {picked && <ArrowRightIcon />}
            </Button>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              {wrong.length > 0 && (
                <Button variant="brand" size="lg" className="sm:flex-1" onClick={() => start(wrong, wrong.length * 2, true)}>
                  <RotateCcwIcon /> Luyện {wrong.length} chữ sai
                </Button>
              )}
              <Button variant={wrong.length ? 'secondary' : 'brand'} size="lg" className="sm:flex-1" onClick={() => start()}>
                <RotateCcwIcon /> Làm lại
              </Button>
              <Button variant="secondary" size="lg" className="sm:flex-1" onClick={() => setQuiz(null)}>
                <SettingsIcon /> Đổi lựa chọn
              </Button>
            </div>
          )}
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}

function RowChip({ row, on, show, onClick }: { row: Row; on: boolean; show: (c: string) => string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={row.chars.map(show).join(' ')}
      className={cn(
        'flex flex-col items-center rounded-xl py-1.5 ring-1 ring-inset transition-colors',
        on ? 'bg-brand/10 ring-2 ring-brand' : 'bg-card ring-border hover:bg-muted',
      )}
    >
      <span lang="ja" className="font-jp text-xl leading-tight">
        {show(row.id)}
      </span>
      <span className="text-[11px] text-muted-foreground">hàng {kanaRomaji(row.id)}</span>
    </button>
  )
}

function GroupHeader({ label, ids, selected, onSet }: { label: string; ids: string[]; selected: string[]; onSet: (ids: string[], on: boolean) => void }) {
  const all = ids.every((id) => selected.includes(id))
  return (
    <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
      <span>{label}</span>
      <button type="button" onClick={() => onSet(ids, !all)} className="font-medium text-brand">
        {all ? 'Bỏ chọn' : 'Chọn hết'}
      </button>
    </div>
  )
}

function Segmented<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: (readonly [T, string])[] }) {
  return (
    <div className="flex rounded-xl bg-muted p-1 text-sm font-medium">
      {options.map(([v, text]) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={cn('flex-1 rounded-lg px-1 py-1.5 transition-all', value === v ? 'bg-card shadow-sm' : 'text-muted-foreground')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card px-2 py-2 ring-1 ring-border">
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

/** Ô nhập số câu tự chọn (1–200) với nút −/+; gõ dở (ô trống) thì chưa lưu, rời ô thì chốt lại. */
function CountInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = (raw: string) => {
    const n = clampCount(Number(raw))
    setText(String(n))
    if (n !== value) onChange(n)
  }
  const step = (d: number) => commit(String(value + d))
  return (
    <div className="mt-2 flex items-center gap-2">
      <Button type="button" variant="secondary" size="icon" onClick={() => step(-1)} disabled={value <= 1} aria-label="Bớt 1 câu">
        <MinusIcon />
      </Button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_COUNT}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          if (e.target.value && n >= 1 && n <= MAX_COUNT) onChange(Math.round(n))
        }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        aria-label="Số câu hỏi"
        className="h-10 w-20 rounded-xl bg-card text-center text-lg font-semibold tabular-nums ring-1 ring-border outline-none focus:ring-2 focus:ring-brand [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button type="button" variant="secondary" size="icon" onClick={() => step(1)} disabled={value >= MAX_COUNT} aria-label="Thêm 1 câu">
        <PlusIcon />
      </Button>
      <span className="text-sm text-muted-foreground">câu (tối đa {MAX_COUNT})</span>
    </div>
  )
}

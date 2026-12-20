import { useMemo, useState } from 'react'
import { GraduationCapIcon, ListChecksIcon, PenLineIcon } from 'lucide-react'
import { DAKUON, GOJUON, kanaRomaji, speakJa, toKatakana } from '@/lib/japanese'
import type { Word } from '@/lib/types'
import KanaQuiz from './kana-quiz'
import { cn } from '@/lib/utils'

// Bảng chữ cái hiragana / katakana: chạm một chữ để nghe và tập viết (lần lượt cả bảng từ chữ đó).
// "Ôn tập" dùng chung Flashcard / Nghe & chọn với từ vựng: mỗi chữ kana là một "từ", nghĩa = romaji.

export type Script = 'hira' | 'kata'

interface Props {
  script: Script
  onScript: (s: Script) => void
  /** Mở luyện viết với danh sách chữ (dạng Word) bắt đầu từ vị trí start. */
  onWrite: (list: Word[], start: number) => void
  /** Mở bảng chọn ôn tập với danh sách chữ. */
  onStudy: (list: Word[]) => void
}

const kanaWord = (c: string): Word => ({
  id: `kana-${c}`,
  kind: 'word',
  hanzi: c,
  pinyin: '',
  meaning: kanaRomaji(c),
  example: '',
  examplePinyin: '',
  exampleMeaning: '',
  topicIds: [],
  createdAt: 0,
  updatedAt: 0,
})

/** Mọi chữ trong bảng (50 âm + âm đục) theo thứ tự đọc, dạng Word. */
export function kanaList(script: Script) {
  const conv = script === 'kata' ? toKatakana : (c: string) => c
  return [...GOJUON, ...DAKUON].flat().filter(Boolean).map((c) => kanaWord(conv(c)))
}

export default function KanaView({ script, onScript, onWrite, onStudy }: Props) {
  const list = useMemo(() => kanaList(script), [script])
  const position = useMemo(() => new Map(list.map((w, i) => [w.hanzi, i])), [list])
  const [section, setSection] = useState<'basic' | 'dakuon' | 'all'>('all')
  const [quizOpen, setQuizOpen] = useState(false)
  const conv = script === 'kata' ? toKatakana : (c: string) => c

  const tap = (c: string) => {
    speakJa(c)
    onWrite(list, position.get(c) ?? 0)
  }

  const studyList = section === 'all' ? list : list.filter((w) => (section === 'dakuon') === DAKUON.flat().some((d) => conv(d) === w.hanzi))

  return (
    <div className="animate-tab-in">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="grid grid-cols-2 rounded-xl bg-muted p-1 text-sm font-medium">
          {(
            [
              ['hira', 'Hiragana', 'あ'],
              ['kata', 'Katakana', 'ア'],
            ] as const
          ).map(([s, label, sample]) => (
            <button
              key={s}
              type="button"
              onClick={() => onScript(s)}
              aria-pressed={script === s}
              className={cn('rounded-lg px-3 py-1.5 transition-all', script === s ? 'bg-card shadow-sm' : 'text-muted-foreground')}
            >
              <span lang="ja" className="mr-1.5 font-jp">
                {sample}
              </span>
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setQuizOpen(true)}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-brand px-3 text-sm font-semibold text-brand-foreground"
          title="Quiz nhận mặt chữ: chọn phiên âm / chọn chữ"
        >
          <ListChecksIcon className="size-4" /> Quiz
        </button>
        <button
          type="button"
          onClick={() => onWrite(studyList, 0)}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-card px-3 text-sm"
          title="Tập viết lần lượt các chữ"
        >
          <PenLineIcon className="size-4" /> <span className="hidden sm:inline">Tập viết</span>
        </button>
        <button
          type="button"
          onClick={() => onStudy(studyList)}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-card px-3 text-sm"
          title="Ôn chữ cái: Flashcard / Nghe & chọn"
        >
          <GraduationCapIcon className="size-4" /> <span className="hidden sm:inline">Ôn tập</span>
        </button>
      </div>

      <div className="mb-3 flex gap-1 text-sm">
        {(
          [
            ['all', 'Cả bảng'],
            ['basic', 'Âm cơ bản'],
            ['dakuon', 'Âm đục'],
          ] as const
        ).map(([s, label]) => (
          <button
            key={s}
            type="button"
            onClick={() => setSection(s)}
            aria-pressed={section === s}
            className={cn('rounded-full px-3 py-1 whitespace-nowrap', section === s ? 'bg-brand text-brand-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto hidden self-center text-xs text-muted-foreground sm:inline">Chạm chữ để nghe & tập viết</span>
      </div>

      {section !== 'dakuon' && <KanaGrid rows={GOJUON} conv={conv} onTap={tap} />}
      {section !== 'basic' && (
        <>
          {section === 'all' && <p className="mt-5 mb-2 text-sm font-semibold text-muted-foreground">Âm đục · bán đục</p>}
          <KanaGrid rows={DAKUON} conv={conv} onTap={tap} />
        </>
      )}
      <KanaQuiz open={quizOpen} onOpenChange={setQuizOpen} script={script} />
    </div>
  )
}

function KanaGrid({ rows, conv, onTap }: { rows: string[][]; conv: (c: string) => string; onTap: (c: string) => void }) {
  return (
    <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
      {rows.flat().map((h, i) => {
        if (!h) return <div key={i} />
        const c = conv(h)
        return (
          <button
            key={i}
            type="button"
            onClick={() => onTap(c)}
            className="flex aspect-[5/4] flex-col items-center justify-center rounded-xl bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-transform hover:bg-brand/5 active:scale-95 sm:aspect-[3/2]"
          >
            <span lang="ja" className="font-jp text-2xl leading-tight sm:text-3xl">
              {c}
            </span>
            <span className="text-xs text-muted-foreground">{kanaRomaji(c)}</span>
          </button>
        )
      })}
    </div>
  )
}

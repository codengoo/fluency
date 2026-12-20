import { Fragment, useState } from 'react'
import { PencilIcon, PenLineIcon, StickyNoteIcon } from 'lucide-react'
import { Emoji } from '@/components/emoji'
import { SpeakButton } from '@/components/speak-button'
import { jaChars, speakJa, toRomaji } from '@/lib/japanese'
import type { JaWord, Topic } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  word: JaWord
  topics?: Topic[]
  hideMeaning?: boolean
  index?: number
  onEdit: (w: JaWord) => void
  onPractice?: (w: JaWord) => void
  /** Kanji → các từ trong sổ có chữ đó. */
  kanjiIndex?: Map<string, JaWord[]>
}

const HAN = /\p{Script=Han}/u
const MAX_RELATED = 6

export function JaWordCard({ word, topics, hideMeaning, index = 0, onEdit, onPractice, kanjiIndex }: Props) {
  const [open, setOpen] = useState(false)
  const reveal = !hideMeaning || open
  const hasExample = Boolean(word.example.trim())
  const tags = topics?.filter((t) => word.topicIds.includes(t.id)) ?? []
  const kana = word.reading.trim()
  const romaji = kana ? toRomaji(kana) : ''
  const showKana = kana && kana !== word.term.trim()
  const long = Array.from(word.term).length > 5

  return (
    <div className="animate-stagger rounded-2xl bg-card shadow-[0_1px_2px_rgb(0_0_0/0.04)]" style={{ '--i': index } as React.CSSProperties}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpen((o) => !o)}
        className="flex items-center gap-3 px-4 py-3 outline-none"
      >
        <div className="flex max-w-[55%] min-w-16 flex-col items-center">
          {showKana && (
            <span lang="ja" className={cn('font-jp text-sm text-muted-foreground transition-opacity', !reveal && 'opacity-0')}>
              {kana}
            </span>
          )}
          <span lang="ja" className={cn('font-jp leading-tight font-medium break-all', long ? 'text-xl' : 'text-3xl')}>
            {word.term}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('truncate font-medium transition-all', !reveal && 'blur-sm select-none')}>{word.meaning || '—'}</p>
          {romaji && <p className={cn('truncate text-xs tracking-wide text-muted-foreground transition-all', !reveal && 'blur-sm select-none')}>{romaji}</p>}
          {tags.length > 0 && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {tags.map((t, i) => (
                <Fragment key={t.id}>
                  {i > 0 && ' · '}
                  <Emoji char={t.emoji} className="mr-1" />
                  {t.name}
                </Fragment>
              ))}
            </p>
          )}
        </div>
        <SpeakButton text={kana || word.term} lang="ja" />
      </div>

      {open && (
        <div className="animate-tab-in border-t border-border/70 px-4 pt-3 pb-3">
          {hasExample ? (
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p lang="ja" className="font-jp text-lg leading-snug">
                  {word.example}
                </p>
                {word.exampleReading && word.exampleReading !== word.example && (
                  <p lang="ja" className="font-jp text-sm text-muted-foreground">
                    {word.exampleReading}
                  </p>
                )}
                {word.exampleReading && <p className="text-xs text-muted-foreground">{toRomaji(word.exampleReading)}</p>}
                {word.exampleMeaning && <p className="text-sm">{word.exampleMeaning}</p>}
              </div>
              <SpeakButton text={word.example} size="sm" lang="ja" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có câu ví dụ.</p>
          )}
          {word.note && (
            <p className="mt-3 rounded-xl bg-muted/60 px-3 py-2 text-sm whitespace-pre-line">
              <StickyNoteIcon className="mr-1.5 inline size-3.5 -translate-y-px text-muted-foreground" />
              {word.note}
            </p>
          )}
          <KanjiRelated word={word} kanjiIndex={kanjiIndex} />
          <div className="mt-2 flex justify-end gap-1">
            {onPractice && jaChars(word.term).length > 0 && (
              <button
                type="button"
                onClick={() => onPractice(word)}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
              >
                <PenLineIcon className="size-3.5" /> Luyện viết
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(word)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
            >
              <PencilIcon className="size-3.5" /> Sửa
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Mỗi kanji trong từ: các từ khác trong sổ có chữ đó (bấm để nghe). */
function KanjiRelated({ word, kanjiIndex }: { word: JaWord; kanjiIndex?: Map<string, JaWord[]> }) {
  const kanji = [...new Set(Array.from(word.term).filter((c) => HAN.test(c)))]
  const rows = kanji.map((k) => ({ k, related: (kanjiIndex?.get(k) ?? []).filter((w) => w.id !== word.id) })).filter((r) => r.related.length)
  if (!rows.length) return null
  return (
    <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
      {rows.map(({ k, related }) => (
        <div key={k} className="flex items-start gap-3">
          <span lang="ja" className="font-jp text-2xl leading-none">
            {k}
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-1">
            {related.slice(0, MAX_RELATED).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => speakJa(w.reading || w.term)}
                title={[w.reading, w.meaning].filter(Boolean).join(' · ')}
                className="inline-flex items-baseline gap-1 rounded-full bg-muted px-2.5 py-0.5 text-sm hover:bg-muted/70"
              >
                <span lang="ja" className="font-jp">
                  {w.term}
                </span>
                {w.meaning && <span className="max-w-28 truncate text-xs text-muted-foreground">{w.meaning}</span>}
              </button>
            ))}
            {related.length > MAX_RELATED && <span className="self-center text-xs text-muted-foreground">+{related.length - MAX_RELATED}</span>}
          </div>
        </div>
      ))}
    </div>
  )
}

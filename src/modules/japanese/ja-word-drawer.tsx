import { useEffect, useMemo, useRef, useState } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { Emoji } from '@/components/emoji'
import { SpeakButton } from '@/components/speak-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog'
import { Textarea } from '@/components/ui/textarea'
import { isKanaOnly, toRomaji } from '@/lib/japanese'
import { removeRecord, saveJaWord, saveTopic, useStore } from '@/lib/store'
import type { JaWord } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Từ đang sửa; null = thêm mới. */
  word: JaWord | null
  /** Chủ đề chọn sẵn khi thêm mới (đang ở trong trang chủ đề). */
  defaultTopicId?: string
}

const EMPTY = { term: '', reading: '', meaning: '', example: '', exampleReading: '', exampleMeaning: '', note: '' }

/** Chữ viết toàn kana thì cách đọc chính là chữ viết. */
const autoReading = (text: string) => (isKanaOnly(text) ? text.trim() : '')

export function JaWordDrawer({ open, onOpenChange, word, defaultTopicId }: Props) {
  const { jaTopics, jaWords } = useStore()
  const [f, setF] = useState(EMPTY)
  const [topicIds, setTopicIds] = useState<string[]>([])
  // Đã sửa tay cách đọc thì không tự điền đè lên nữa.
  const [manual, setManual] = useState({ reading: false, example: false })
  const [newTopic, setNewTopic] = useState<string | null>(null)
  const termRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    if (word) {
      setF({
        term: word.term,
        reading: word.reading,
        meaning: word.meaning,
        example: word.example,
        exampleReading: word.exampleReading,
        exampleMeaning: word.exampleMeaning,
        note: word.note ?? '',
      })
      setTopicIds(word.topicIds)
      setManual({ reading: word.reading !== autoReading(word.term), example: word.exampleReading !== autoReading(word.example) })
    } else {
      setF(EMPTY)
      setTopicIds(defaultTopicId ? [defaultTopicId] : [])
      setManual({ reading: false, example: false })
    }
    setNewTopic(null)
  }, [open, word, defaultTopicId])

  const duplicate = useMemo(() => {
    const t = f.term.trim()
    return t ? jaWords.find((w) => w.term === t && w.id !== word?.id) : undefined
  }, [f.term, jaWords, word])

  const setTerm = (term: string) => setF((s) => ({ ...s, term, reading: manual.reading ? s.reading : autoReading(term) }))
  const setExample = (example: string) => setF((s) => ({ ...s, example, exampleReading: manual.example ? s.exampleReading : autoReading(example) }))

  const toggleTopic = (id: string) => setTopicIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  const addTopic = () => {
    const name = newTopic?.trim()
    if (!name) return setNewTopic(null)
    const t = saveTopic({ name, emoji: '📚', kind: 'jtopic' })
    setTopicIds((ids) => [...ids, t.id])
    setNewTopic(null)
  }

  const submit = (keepOpen: boolean) => {
    const term = f.term.trim()
    if (!term) return toast.error('Nhập từ trước đã')
    saveJaWord({
      id: word?.id,
      term,
      reading: f.reading.trim() || autoReading(term),
      meaning: f.meaning.trim(),
      example: f.example.trim(),
      exampleReading: f.exampleReading.trim(),
      exampleMeaning: f.exampleMeaning.trim(),
      note: f.note.trim(),
      topicIds,
    })
    if (keepOpen) {
      toast.success(`Đã lưu ${term}`)
      setF(EMPTY)
      setManual({ reading: false, example: false })
      termRef.current?.focus()
    } else {
      toast.success(word ? 'Đã cập nhật' : `Đã thêm ${term}`)
      onOpenChange(false)
    }
  }

  const remove = () => {
    if (!word || !confirm(`Xóa từ "${word.term}"?`)) return
    removeRecord(word.id)
    toast.success('Đã xóa')
    onOpenChange(false)
  }

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{word ? 'Sửa từ' : 'Thêm từ mới'}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>Gõ chữ viết (kanji / kana) và cách đọc bằng kana; romaji tự sinh.</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <ResponsiveDialogBody>
          <form
            className="sheet-stagger flex flex-col gap-4 pb-4"
            onSubmit={(e) => {
              e.preventDefault()
              submit(false)
            }}
          >
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="ja-term">Từ (kanji / kana)</Label>
                <Input
                  id="ja-term"
                  ref={termRef}
                  lang="ja"
                  value={f.term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="食べる"
                  autoComplete="off"
                  className="h-14 font-jp text-3xl md:text-3xl"
                />
              </div>
              <SpeakButton text={f.reading || f.term} className="mb-2" lang="ja" />
            </div>
            {duplicate && <p className="-mt-2 text-xs text-amber-600 dark:text-amber-400">Đã có từ này trong sổ ({duplicate.meaning || duplicate.reading}).</p>}

            <ReadingField
              id="ja-reading"
              label="Cách đọc (kana)"
              value={f.reading}
              placeholder="たべる"
              onChange={(reading) => {
                setF((s) => ({ ...s, reading }))
                setManual((m) => ({ ...m, reading: true }))
              }}
            />

            <div className="space-y-1.5">
              <Label htmlFor="ja-meaning">Nghĩa tiếng Việt</Label>
              <Input id="ja-meaning" value={f.meaning} onChange={(e) => setF((s) => ({ ...s, meaning: e.target.value }))} placeholder="ăn" />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ja-example">Câu ví dụ</Label>
              <div className="grid grid-cols-[1fr_auto] items-start gap-2">
                <Textarea
                  id="ja-example"
                  lang="ja"
                  rows={2}
                  value={f.example}
                  onChange={(e) => setExample(e.target.value)}
                  placeholder="毎朝パンを食べます。"
                  className="font-jp text-lg md:text-lg"
                />
                <SpeakButton text={f.example} size="sm" className="mt-1" lang="ja" />
              </div>
            </div>

            <ReadingField
              id="ja-example-reading"
              label="Cách đọc câu ví dụ"
              value={f.exampleReading}
              placeholder="まいあさパンをたべます。"
              multiline
              onChange={(exampleReading) => {
                setF((s) => ({ ...s, exampleReading }))
                setManual((m) => ({ ...m, example: true }))
              }}
            />

            <div className="space-y-1.5">
              <Label htmlFor="ja-example-meaning">Nghĩa câu ví dụ</Label>
              <Textarea
                id="ja-example-meaning"
                rows={2}
                value={f.exampleMeaning}
                onChange={(e) => setF((s) => ({ ...s, exampleMeaning: e.target.value }))}
                placeholder="Sáng nào tôi cũng ăn bánh mì."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ja-note">Ghi chú</Label>
              <Textarea
                id="ja-note"
                rows={2}
                value={f.note}
                onChange={(e) => setF((s) => ({ ...s, note: e.target.value }))}
                placeholder="Mẹo nhớ, cách dùng, từ dễ nhầm…"
              />
            </div>

            <div className="space-y-2">
              <Label>Chủ đề</Label>
              <div className="flex flex-wrap gap-2">
                {jaTopics.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTopic(t.id)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-sm transition-colors',
                      topicIds.includes(t.id) ? 'border-brand bg-brand text-brand-foreground' : 'bg-background hover:bg-muted',
                    )}
                  >
                    <Emoji char={t.emoji} className="mr-1" />
                    {t.name}
                  </button>
                ))}
                {newTopic === null ? (
                  <button
                    type="button"
                    onClick={() => setNewTopic('')}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
                  >
                    <PlusIcon className="size-3.5" /> Chủ đề mới
                  </button>
                ) : (
                  <Input
                    autoFocus
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    onBlur={addTopic}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addTopic()
                      }
                      if (e.key === 'Escape') setNewTopic(null)
                    }}
                    placeholder="Tên chủ đề…"
                    className="h-9 w-44 rounded-full"
                  />
                )}
              </div>
            </div>
            <button type="submit" hidden />
          </form>
        </ResponsiveDialogBody>

        <ResponsiveDialogFooter>
          <div className="flex gap-2">
            {word ? (
              <Button type="button" variant="destructive" size="lg" className="h-12" onClick={remove} aria-label="Xóa từ">
                <Trash2Icon />
              </Button>
            ) : (
              <Button type="button" variant="secondary" size="lg" className="h-12 flex-1" onClick={() => submit(true)}>
                Lưu & thêm tiếp
              </Button>
            )}
            <Button type="button" variant="brand" size="lg" className="h-12 flex-1" onClick={() => submit(false)}>
              {word ? 'Lưu thay đổi' : 'Lưu'}
            </Button>
          </div>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}

/** Ô cách đọc (kana) + dòng romaji xem trước. */
function ReadingField(props: { id: string; label: string; value: string; placeholder: string; multiline?: boolean; onChange: (v: string) => void }) {
  const Field = props.multiline ? Textarea : Input
  const romaji = props.value.trim() ? toRomaji(props.value) : ''
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Field
        id={props.id}
        lang="ja"
        value={props.value}
        onChange={(e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="font-jp"
        {...(props.multiline ? { rows: 2 } : {})}
      />
      {romaji && romaji !== props.value.trim() && <p className="text-xs text-muted-foreground">{romaji}</p>}
    </div>
  )
}

// Những chỗ khác nhau giữa tiếng Trung và tiếng Nhật khi dùng chung các màn ôn tập / luyện viết.
// Màn ôn tập nhận Word (chữ = hanzi, cách đọc = pinyin); từ tiếng Nhật được chuyển sang dạng đó (jaAsWord).

import { speak } from './chinese'
import { speakJa, toRomaji } from './japanese'
import type { JaWord, Word } from './types'

export type Lang = 'zh' | 'ja'

export const fontClass = (lang: Lang) => (lang === 'ja' ? 'font-jp' : 'font-hanzi')
/** Thuộc tính lang cho thẻ chứa chữ (trình duyệt chọn đúng nét chữ Nhật / Trung). */
export const htmlLang = (lang: Lang) => (lang === 'ja' ? 'ja' : 'zh-CN')

export function speakIn(lang: Lang, text: string, opts: { rate?: number } = {}) {
  return lang === 'ja' ? speakJa(text, opts) : speak(text, opts)
}

/** Dòng cách đọc hiện dưới / trên chữ: pinyin (Trung); kana + romaji (Nhật, bỏ kana nếu trùng chữ viết). */
export function readingOf(w: Pick<Word, 'hanzi' | 'pinyin'>, lang: Lang) {
  if (lang === 'zh') return w.pinyin
  const kana = w.pinyin.trim()
  if (!kana) return ''
  const romaji = toRomaji(kana)
  const parts = kana === w.hanzi.trim() ? [romaji] : [kana, romaji]
  return parts.filter((p, i) => p && (i === 0 || p !== parts[0])).join(' · ')
}

/** Từ tiếng Nhật → dạng Word để dùng chung Flashcard / Nghe & chọn / Luyện viết. */
export function jaAsWord(w: JaWord): Word {
  return {
    id: w.id,
    kind: 'word',
    hanzi: w.term,
    pinyin: w.reading,
    meaning: w.meaning,
    example: w.example,
    examplePinyin: w.exampleReading,
    exampleMeaning: w.exampleMeaning,
    note: w.note,
    topicIds: w.topicIds,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  }
}

/** Chữ đưa cho giọng đọc: tiếng Nhật đọc theo kana (kanji có nhiều âm, máy dễ đọc sai, vd. 四 よん / し). */
export function speechOf(w: Pick<Word, 'hanzi' | 'pinyin'>, lang: Lang) {
  return lang === 'ja' ? w.pinyin.trim() || w.hanzi : w.hanzi
}

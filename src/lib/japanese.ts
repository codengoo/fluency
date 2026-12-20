// Tiếng Nhật: nhận diện kana / kanji, chuyển kana → romaji (Hepburn), đọc to bằng Web Speech API (giọng ja-JP).

import { useSyncExternalStore } from 'react'

const HAN = /\p{Script=Han}/u
const KANA = /[ぁ-ゖゝゞァ-ヺー-ヾ]/
// Chữ viết được trong luyện viết: kanji, hiragana, katakana, dấu kéo dài ー, ký hiệu lặp 々.
const WRITABLE = /[\p{Script=Han}ぁ-ゖァ-ヺー々]/u

export const hasKanji = (text: string) => HAN.test(text)
export const hasKana = (text: string) => KANA.test(text)
export const hasJapanese = (text: string) => HAN.test(text) || KANA.test(text)

/** Chỉ gồm kana (và khoảng trắng / dấu câu): cách đọc chính là chữ viết. */
export function isKanaOnly(text: string) {
  const t = text.replace(/[\s、。！？・「」『』（）!?.,]/g, '')
  return t.length > 0 && [...t].every((c) => KANA.test(c))
}

/** Các chữ luyện viết được trong chuỗi (bỏ dấu câu, chữ Latin, khoảng trắng). */
export function jaChars(text: string) {
  return Array.from(text).filter((c) => WRITABLE.test(c))
}

/** Katakana → hiragana (để tra romaji chung một bảng). */
export function toHiragana(text: string) {
  return text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
}

// ───────────── Romaji ─────────────

const BASE: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o', ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゎ: 'wa', ゕ: 'ka', ゖ: 'ke',
}

// Hai chữ ghép (âm ghép yōon + âm ngoại lai hay gặp trong katakana).
const PAIR: Record<string, string> = {
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho', しぇ: 'she',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', ちぇ: 'che',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo', じぇ: 'je',
  ぢゃ: 'ja', ぢゅ: 'ju', ぢょ: 'jo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo', ふゅ: 'fyu',
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', でゅ: 'dyu', てゅ: 'tyu',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo', つぁ: 'tsa', つぃ: 'tsi', つぇ: 'tse', つぉ: 'tso',
  ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo', いぇ: 'ye',
}

/** Kana → romaji Hepburn (vd. がっこう → gakkou, コーヒー → koohii, きんえん → kin'en). Chữ khác giữ nguyên. */
export function toRomaji(text: string) {
  const s = toHiragana(text)
  let out = ''
  let i = 0
  let geminate = false
  while (i < s.length) {
    const c = s[i]
    const pair = s.slice(i, i + 2)
    let r: string | undefined
    let len = 1
    if (PAIR[pair]) {
      r = PAIR[pair]
      len = 2
    } else if (s[i + 1] && 'ゃゅょ'.includes(s[i + 1]) && 'きぎにひびぴみり'.includes(c)) {
      // きゃ → kya, にゅ → nyu…
      r = BASE[c].slice(0, -1) + BASE[s[i + 1]]
      len = 2
    } else if (c === 'っ' || c === 'ッ') {
      geminate = true
      i++
      continue
    } else if (c === 'ー') {
      const v = out.match(/[aeiou]$/)
      out += v ? v[0] : '-'
      i++
      continue
    } else {
      r = BASE[c]
    }
    if (r === undefined) {
      out += geminate ? 'っ' : ''
      out += c === '　' ? ' ' : c
    } else {
      if (geminate) out += r.startsWith('ch') ? 't' : r[0]
      // ん trước nguyên âm / y: thêm dấu ' để không đọc nhầm (kin'en ≠ kinen).
      if (r === 'n' && /^[aeiouy]/.test(romajiAt(s, i + 1))) r = "n'"
      out += r
    }
    geminate = false
    i += len
  }
  return out
    // Trợ từ は trong lời chào đọc là wa.
    .replace(/(konnichi|konban)ha/g, '$1wa')
    .replace(/、/g, ', ').replace(/。/g, '. ').replace(/[！]/g, '! ').replace(/[？]/g, '? ').replace(/\s+/g, ' ').trim()
}

function romajiAt(s: string, i: number) {
  return PAIR[s.slice(i, i + 2)] ?? BASE[s[i]] ?? ''
}

// ───────────── Bảng kana ─────────────

/** Bảng 50 âm (hiragana); ô trống = ''. Katakana suy ra bằng cách cộng 0x60. */
export const GOJUON: string[][] = [
  ['あ', 'い', 'う', 'え', 'お'],
  ['か', 'き', 'く', 'け', 'こ'],
  ['さ', 'し', 'す', 'せ', 'そ'],
  ['た', 'ち', 'つ', 'て', 'と'],
  ['な', 'に', 'ぬ', 'ね', 'の'],
  ['は', 'ひ', 'ふ', 'へ', 'ほ'],
  ['ま', 'み', 'む', 'め', 'も'],
  ['や', '', 'ゆ', '', 'よ'],
  ['ら', 'り', 'る', 'れ', 'ろ'],
  ['わ', '', '', '', 'を'],
  ['ん', '', '', '', ''],
]

/** Âm đục / bán đục. */
export const DAKUON: string[][] = [
  ['が', 'ぎ', 'ぐ', 'げ', 'ご'],
  ['ざ', 'じ', 'ず', 'ぜ', 'ぞ'],
  ['だ', 'ぢ', 'づ', 'で', 'ど'],
  ['ば', 'び', 'ぶ', 'べ', 'ぼ'],
  ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ'],
]

/** Romaji trong bảng chữ cái: を viết "wo" (cách học quen thuộc) dù đọc như お. */
export const kanaRomaji = (c: string) => (c === 'を' || c === 'ヲ' ? 'wo' : toRomaji(c))

export const toKatakana = (text: string) => text.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))

// ───────────── Đọc to ─────────────

export type JaTtsSettings = { voiceURI: string; rate: number }
const TTS_KEY = 'fluency:tts-ja'
export const JA_TTS_DEFAULTS: JaTtsSettings = { voiceURI: '', rate: 0.85 }

export function canSpeakJa() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

function loadTts(): JaTtsSettings {
  try {
    return { ...JA_TTS_DEFAULTS, ...(JSON.parse(localStorage.getItem(TTS_KEY) ?? '{}') as Partial<JaTtsSettings>) }
  } catch {
    return { ...JA_TTS_DEFAULTS }
  }
}

let settings: JaTtsSettings = typeof window !== 'undefined' ? loadTts() : { ...JA_TTS_DEFAULTS }
let voices: SpeechSynthesisVoice[] = []
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const isJapanese = (v: SpeechSynthesisVoice) => /^ja([-_]|$)/i.test(v.lang) || /japanese|日本語/i.test(v.name)

function refresh() {
  const all = canSpeakJa() ? speechSynthesis.getVoices() : []
  // Giọng chất lượng cao (Google / Microsoft Online / iOS Kyoko, O-ren…) lên đầu.
  const rank = (v: SpeechSynthesisVoice) => (/natural|online|google|premium|enhanced|kyoko|nanami/i.test(v.name) ? 0 : 1)
  voices = all.filter(isJapanese).sort((a, b) => rank(a) - rank(b))
  notify()
}

if (canSpeakJa()) {
  speechSynthesis.addEventListener?.('voiceschanged', refresh)
  refresh()
}

export function japaneseVoices() {
  return voices
}

export function hasJapaneseVoice() {
  return voices.length > 0
}

export function getJaTts() {
  return settings
}

export function setJaTts(patch: Partial<JaTtsSettings>) {
  settings = { ...settings, ...patch }
  try {
    localStorage.setItem(TTS_KEY, JSON.stringify(settings))
  } catch {}
  notify()
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useJaTts() {
  const s = useSyncExternalStore(subscribe, getJaTts)
  const v = useSyncExternalStore(subscribe, japaneseVoices)
  return { settings: s, voices: v }
}

export function speakJa(text: string, opts: Partial<JaTtsSettings> = {}) {
  if (!canSpeakJa() || !text.trim()) return false
  const cfg = { ...settings, ...opts }
  const voice = voices.find((v) => v.voiceURI === cfg.voiceURI) ?? voices[0]
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang ?? 'ja-JP'
  if (voice) u.voice = voice
  u.rate = cfg.rate
  speechSynthesis.speak(u)
  return true
}

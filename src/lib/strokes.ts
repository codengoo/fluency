// Dữ liệu nét chữ cho luyện viết: mỗi chữ một file JSON (Make Me a Hanzi, qua gói hanzi-writer-data trên jsDelivr).
// Tải khi cần; service worker cache lại (cache `cdn-…`) nên chữ đã luyện một lần thì lần sau viết được khi offline.

import type { CharacterJson } from 'hanzi-writer'

const HAN = /\p{Script=Han}/u
const DATA_URL = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/'

/** Các chữ Hán trong chuỗi (bỏ dấu câu, chữ Latin, khoảng trắng). */
export function hanChars(text: string) {
  return Array.from(text).filter((c) => HAN.test(c))
}

export class StrokeError extends Error {
  readonly reason: 'missing' | 'network'
  constructor(reason: 'missing' | 'network') {
    super(reason === 'missing' ? 'Chưa có dữ liệu nét cho chữ này' : 'Không tải được dữ liệu nét (mất mạng?)')
    this.reason = reason
  }
}

const memo = new Map<string, Promise<CharacterJson>>()

export function loadStrokes(char: string): Promise<CharacterJson> {
  let p = memo.get(char)
  if (!p) {
    p = fetch(DATA_URL + encodeURIComponent(char) + '.json')
      .catch(() => {
        throw new StrokeError('network')
      })
      .then((res) => {
        if (res.status === 404) throw new StrokeError('missing')
        if (!res.ok) throw new StrokeError('network')
        return res.json() as Promise<CharacterJson>
      })
    // Lỗi thì không nhớ, để lần sau (có mạng lại) thử tiếp.
    p.catch(() => memo.delete(char))
    memo.set(char, p)
  }
  return p
}

// ───────────── Tiếng Nhật ─────────────
// Nét chữ Nhật (kanji theo thứ tự nét Nhật + hiragana / katakana) lấy từ AnimCJK (svgsJa / svgsJaKana, giấy phép Arphic PL),
// mỗi chữ một file SVG trên jsDelivr. SVG có:
//   <path id="z{mã}d{n}[a|b]" d="…"/>                        hình nét thứ n (nét bị cắt làm hai phần thì có a, b)
//   <path clip-path="url(#z{mã}c{n}[a|b])" d="M x y L x y…"/>  đường trục của nét (dùng để vẽ minh họa / chấm nét)
// Hanzi Writer dùng hệ tọa độ của Make Me a Hanzi (trục y hướng lên, lệch 900) nên phải lật y: y' = 900 − y.

const JA_DATA_URL = 'https://cdn.jsdelivr.net/gh/parsimonhi/animCJK@5bcfadee2ecdea8f87bea22fef6985017b116191/'
const KANA_RE = /[ぁ-ゖァ-ヺー]/

const flipPath = (d: string) => {
  // Chỉ có lệnh tuyệt đối M/L/Q/C/Z với cặp số x y → lật mỗi số thứ hai.
  if (/[^MLQCZ\d\s.,-]/.test(d)) throw new StrokeError('missing')
  let i = 0
  return d.replace(/-?\d+(?:\.\d+)?/g, (n) => (i++ % 2 ? String(900 - Number(n)) : n))
}

export function parseAnimCjk(svg: string, code: number): CharacterJson {
  const shapes = new Map<number, string[]>()
  const medians = new Map<number, number[][]>()
  for (const m of svg.matchAll(new RegExp(`<path id="z${code}d([0-9]+)[a-z]?" d="([^"]+)"`, 'g'))) {
    const n = Number(m[1])
    shapes.set(n, [...(shapes.get(n) ?? []), flipPath(m[2])])
  }
  for (const m of svg.matchAll(new RegExp(`clip-path="url[(]#z${code}c([0-9]+)[a-z]?[)]" d="([^"]+)"`, 'g'))) {
    const n = Number(m[1])
    // Nét cắt đôi: hai phần chung một nét, giữ trục của phần đầu (phần sau là bản dời ra ngoài khung để tô).
    if (medians.has(n)) continue
    const nums = m[2].match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? []
    const pts: number[][] = []
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], 900 - nums[i + 1]])
    medians.set(n, pts)
  }
  const order = [...shapes.keys()].sort((a, b) => a - b)
  if (!order.length || order.some((n) => !medians.has(n))) throw new StrokeError('missing')
  return { strokes: order.map((n) => shapes.get(n)!.join(' ')), medians: order.map((n) => medians.get(n)!), radStrokes: [] }
}

const jaMemo = new Map<string, Promise<CharacterJson>>()

export function loadJaStrokes(char: string): Promise<CharacterJson> {
  let p = jaMemo.get(char)
  if (!p) {
    const code = char.codePointAt(0)!
    const dir = KANA_RE.test(char) ? 'svgsJaKana' : 'svgsJa'
    p = fetch(`${JA_DATA_URL}${dir}/${code}.svg`)
      .catch(() => {
        throw new StrokeError('network')
      })
      .then(async (res) => {
        if (res.status === 404 || res.status === 403) throw new StrokeError('missing')
        if (!res.ok) throw new StrokeError('network')
        return parseAnimCjk(await res.text(), code)
      })
    p.catch(() => jaMemo.delete(char))
    jaMemo.set(char, p)
  }
  return p
}

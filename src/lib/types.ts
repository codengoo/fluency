export interface Word {
  id: string
  kind: 'word'
  hanzi: string
  pinyin: string
  meaning: string
  example: string
  examplePinyin: string
  exampleMeaning: string
  /** Ghi chú tự do (mẹo nhớ, cách dùng…). Bản ghi cũ không có. */
  note?: string
  topicIds: string[]
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

/** Từ vựng tiếng Nhật. */
export interface JaWord {
  id: string
  kind: 'jword'
  /** Chữ viết: kanji / kana (vd. 食べる). */
  term: string
  /** Cách đọc bằng kana (vd. たべる); romaji tự sinh khi hiện. */
  reading: string
  meaning: string
  example: string
  exampleReading: string
  exampleMeaning: string
  note?: string
  topicIds: string[]
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

/** Chủ đề: 'topic' cho tiếng Trung, 'jtopic' cho tiếng Nhật (hai module không lẫn chủ đề của nhau). */
export interface Topic {
  id: string
  kind: 'topic' | 'jtopic'
  name: string
  emoji: string
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

/** Bài đọc tiếng Anh (dán vào để nghe đọc lại). */
export interface Reading {
  id: string
  kind: 'reading'
  lang: 'en'
  title: string
  text: string
  createdAt: number
  updatedAt: number
  deleted?: boolean
}

export type Rec = Word | Topic | Reading | JaWord

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error'

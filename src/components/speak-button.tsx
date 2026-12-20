import { Volume2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { canSpeak, hasChineseVoice } from '@/lib/chinese'
import { hasJapaneseVoice } from '@/lib/japanese'
import { speakIn, type Lang } from '@/lib/lang'
import { cn } from '@/lib/utils'

const warned: Record<Lang, boolean> = { zh: false, ja: false }

const MISSING: Record<Lang, { title: string; description: string }> = {
  zh: {
    title: 'Máy chưa có giọng đọc tiếng Trung',
    description: 'Cài thêm giọng "Chinese (Simplified)" trong cài đặt ngôn ngữ / giọng nói của hệ điều hành.',
  },
  ja: {
    title: 'Máy chưa có giọng đọc tiếng Nhật',
    description: 'Cài thêm giọng "Japanese" (日本語) trong cài đặt ngôn ngữ / giọng nói của hệ điều hành.',
  },
}

export function SpeakButton({ text, className, size = 'md', lang = 'zh' }: { text: string; className?: string; size?: 'sm' | 'md'; lang?: Lang }) {
  if (!canSpeak() || !text.trim()) return null
  return (
    <button
      type="button"
      aria-label="Đọc to"
      onClick={(e) => {
        e.stopPropagation()
        speakIn(lang, text)
        const hasVoice = lang === 'ja' ? hasJapaneseVoice() : hasChineseVoice()
        if (!warned[lang] && !hasVoice) {
          warned[lang] = true
          toast.warning(MISSING[lang].title, { description: MISSING[lang].description })
        }
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full text-brand transition-colors hover:bg-brand/10 active:scale-95',
        size === 'md' ? 'size-10' : 'size-8',
        className,
      )}
    >
      <Volume2Icon className={size === 'md' ? 'size-5' : 'size-4'} />
    </button>
  )
}

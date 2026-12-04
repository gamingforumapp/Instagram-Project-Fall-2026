'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { updatePost } from '@/lib/posts/actions'
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH } from '@/lib/posts/constants'

type EditPostFormProps = {
  postId: string
  initialTitle: string
  initialContent: string
  imageUrl: string | null
  clipUrl: string | null
}

export default function EditPostForm({
  postId,
  initialTitle,
  initialContent,
  imageUrl,
  clipUrl,
}: EditPostFormProps) {
  const router = useRouter()

  const [title, setTitle] = useState(initialTitle)
  const [content, setContent] = useState(initialContent)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSaving(true)

    let failure: string | null = null
    try {
      const result = await updatePost({ postId, title, content })
      if (!result.ok) failure = result.error
    } catch {
      failure = 'Your post could not be saved. Please try again.'
    }

    if (failure) {
      setErrorMsg(failure)
      setSaving(false)
      return
    }

    // Stays in the saving state until the post page has loaded.
    router.push(`/posts/${postId}`)
    router.refresh()
  }

  const changed = title.trim() !== initialTitle || content !== initialContent
  const canSave = changed && title.trim() !== '' && !saving

  const fieldClass =
    'w-full rounded-lg border border-[#282c34] bg-[#11151b] text-sm text-[#f4f1eb] placeholder-zinc-500 outline-none focus:border-[#e9b74e]'

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-[#292d34] bg-[#101319] p-4">
        <div className="relative">
          <label htmlFor="title" className="sr-only">
            Title
          </label>
          <input
            id="title"
            type="text"
            required
            maxLength={MAX_TITLE_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title*"
            className={`${fieldClass} py-3 pl-4 pr-20`}
          />
          <span className="absolute inset-y-0 right-3 flex items-center text-xs text-zinc-500">
            {title.length}/{MAX_TITLE_LENGTH}
          </span>
        </div>

        <div>
          <label htmlFor="content" className="sr-only">
            Body text
          </label>
          <textarea
            id="content"
            rows={10}
            maxLength={MAX_CONTENT_LENGTH}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Body text (optional)"
            className={`${fieldClass} p-4`}
          />
        </div>

        {imageUrl && (
          <div className="space-y-2">
            {/* A user upload in the public R2 media bucket. next/image would
                need the media host added to next.config.ts. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt="The image on this post"
              className="max-h-80 rounded-lg border border-[#292d34]"
            />
            <p className="text-xs text-zinc-400">
              The image can&apos;t be changed here. To use a different one,
              delete this post and post again.
            </p>
          </div>
        )}

        {clipUrl && (
          <div className="space-y-2">
            {/* A user upload in the public R2 media bucket. */}
            <video
              src={clipUrl}
              controls
              playsInline
              preload="metadata"
              aria-label="The clip on this post"
              className="max-h-80 rounded-lg border border-[#292d34] bg-black"
            />
            <p className="text-xs text-zinc-400">
              The clip can&apos;t be changed here. To use a different one,
              delete this post and post again.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={`/posts/${postId}`}
          className="rounded-lg border border-[#30343b] px-4 py-2 text-sm hover:bg-[#171b22]"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={!canSave}
          className="rounded-lg bg-[#e9b74e] px-4 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}

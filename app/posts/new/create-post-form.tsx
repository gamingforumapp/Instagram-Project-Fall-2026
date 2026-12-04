'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Tables } from '@/lib/database.types'
import { createPost, type CreatePostResult } from '@/lib/posts/actions'
import {
  createClipUpload,
  createImageUpload,
  discardClipUpload,
  discardImageUpload,
} from '@/lib/posts/upload-actions'
import {
  CLIP_EXTENSIONS,
  IMAGE_EXTENSIONS,
  MAX_CLIP_BYTES,
  MAX_CONTENT_LENGTH,
  MAX_IMAGE_BYTES,
  MAX_TITLE_LENGTH,
} from '@/lib/posts/constants'

type CreatePostFormProps = {
  communities: Pick<Tables<'communities'>, 'id' | 'name'>[]
}

type Tab = 'text' | 'images' | 'clip'

type UploadLink =
  | { ok: true; key: string; uploadUrl: string }
  | { ok: false; error: string }

// Sends one file straight to storage through a short-lived link from the
// server. Returns the file's key, or the message to show.
async function uploadFile(
  file: File,
  getLink: (input: { contentType: string; size: number }) => Promise<UploadLink>,
  failure: string
): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  let link: UploadLink
  try {
    link = await getLink({ contentType: file.type, size: file.size })
  } catch {
    link = { ok: false, error: failure }
  }
  if (!link.ok) return link

  try {
    const response = await fetch(link.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file,
    })
    if (response.ok) return { ok: true, key: link.key }
  } catch {
    // Reported below, the same as a refused upload.
  }
  return { ok: false, error: failure }
}

export default function CreatePostForm({ communities }: CreatePostFormProps) {
  const router = useRouter()
  const imageInput = useRef<HTMLInputElement>(null)
  const clipInput = useRef<HTMLInputElement>(null)

  const [communityId, setCommunityId] = useState('')
  const [tab, setTab] = useState<Tab>('text')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  // A post has an image or a clip, not both, so picking one clears the other.
  const [image, setImage] = useState<File | null>(null)
  const [clip, setClip] = useState<File | null>(null)
  const [clipDuration, setClipDuration] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const imagePreviewUrl = useMemo(
    () => (image ? URL.createObjectURL(image) : null),
    [image]
  )
  const clipPreviewUrl = useMemo(
    () => (clip ? URL.createObjectURL(clip) : null),
    [clip]
  )

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl)
    }
  }, [imagePreviewUrl])

  useEffect(() => {
    return () => {
      if (clipPreviewUrl) URL.revokeObjectURL(clipPreviewUrl)
    }
  }, [clipPreviewUrl])

  const removeImage = () => {
    setImage(null)
    if (imageInput.current) imageInput.current.value = ''
  }

  const removeClip = () => {
    setClip(null)
    setClipDuration(null)
    if (clipInput.current) clipInput.current.value = ''
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setErrorMsg(null)
    if (!IMAGE_EXTENSIONS[file.type]) {
      setErrorMsg('Images must be PNG, JPEG, WebP, or GIF.')
      removeImage()
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setErrorMsg('Images can be up to 5 MB.')
      removeImage()
      return
    }

    setImage(file)
    removeClip()
  }

  const handleClipChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setErrorMsg(null)
    if (!Object.hasOwn(CLIP_EXTENSIONS, file.type)) {
      setErrorMsg('Clips must be MP4 or WebM.')
      removeClip()
      return
    }
    if (file.size > MAX_CLIP_BYTES) {
      setErrorMsg('Clips can be up to 50 MB.')
      removeClip()
      return
    }

    setClipDuration(null)
    setClip(file)
    removeImage()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setLoading(true)

    let imagePath: string | null = null
    let clipKey: string | null = null

    if (image) {
      const upload = await uploadFile(
        image,
        createImageUpload,
        'Your image could not be uploaded. Please try again.'
      )
      if (!upload.ok) {
        setErrorMsg(upload.error)
        setLoading(false)
        return
      }
      imagePath = upload.key
    }

    if (clip) {
      const upload = await uploadFile(
        clip,
        createClipUpload,
        'Your clip could not be uploaded. Please try again.'
      )
      if (!upload.ok) {
        setErrorMsg(upload.error)
        setLoading(false)
        return
      }
      clipKey = upload.key
    }

    let result: CreatePostResult
    try {
      result = await createPost({
        communityId,
        title,
        content,
        imagePath,
        clip: clipKey ? { key: clipKey, durationSeconds: clipDuration } : null,
      })
    } catch {
      result = {
        ok: false,
        error: 'Your post could not be saved. Please try again.',
      }
    }

    if (!result.ok) {
      // Don't leave an unused file behind, since it counts against storage.
      if (imagePath) {
        await discardImageUpload(imagePath).catch(() => {})
      }
      if (clipKey) {
        await discardClipUpload(clipKey).catch(() => {})
      }
      setErrorMsg(result.error)
      setLoading(false)
      return
    }

    // Opens the new post. Stays in the loading state until its page has loaded.
    router.push(`/posts/${result.postId}`)
    router.refresh()
  }

  const canSubmit = communityId !== '' && title.trim() !== '' && !loading

  const tabClass = (name: Tab) =>
    `-mb-px border-b-2 px-1 pb-2 font-semibold transition-colors ${
      tab === name
        ? 'border-[#e9b74e] text-[#e9b74e]'
        : 'border-transparent text-zinc-400 hover:text-white'
    }`

  const fieldClass =
    'w-full rounded-lg border border-[#282c34] bg-[#11151b] text-sm text-[#f4f1eb] placeholder-zinc-500 outline-none focus:border-[#e9b74e]'

  const fileInputClass =
    'block w-full text-sm text-zinc-400 file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-[#30343b] file:bg-transparent file:px-3 file:py-2 file:text-sm file:text-[#f4f1eb] hover:file:bg-[#171b22]'

  const removeButtonClass =
    'rounded-lg border border-[#30343b] px-3 py-2 text-xs hover:bg-[#171b22]'

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      {errorMsg && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {errorMsg}
        </div>
      )}

      <div>
        <label htmlFor="community" className="sr-only">
          Community
        </label>
        <select
          id="community"
          required
          value={communityId}
          onChange={(e) => setCommunityId(e.target.value)}
          className={`${fieldClass} px-4 py-3`}
        >
          <option value="">Select a community</option>
          {communities.map((community) => (
            <option key={community.id} value={community.id}>
              r/{community.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-5 border-b border-[#1e2228] text-sm">
        <button
          type="button"
          aria-pressed={tab === 'text'}
          onClick={() => setTab('text')}
          className={tabClass('text')}
        >
          Text
        </button>
        <button
          type="button"
          aria-pressed={tab === 'images'}
          onClick={() => setTab('images')}
          className={tabClass('images')}
        >
          Images
        </button>
        <button
          type="button"
          aria-pressed={tab === 'clip'}
          onClick={() => setTab('clip')}
          className={tabClass('clip')}
        >
          Clip
        </button>
      </div>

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

        {tab === 'text' && (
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
            {image && (
              <p className="mt-2 text-xs text-zinc-400">
                1 image attached: {image.name}
              </p>
            )}
            {clip && (
              <p className="mt-2 text-xs text-zinc-400">
                1 clip attached: {clip.name}
              </p>
            )}
          </div>
        )}

        {tab === 'images' && (
          <div className="space-y-3">
            <label htmlFor="image" className="block text-sm text-zinc-400">
              Image (optional): PNG, JPEG, WebP, or GIF, up to 5 MB
            </label>
            <input
              id="image"
              ref={imageInput}
              type="file"
              accept={Object.keys(IMAGE_EXTENSIONS).join(',')}
              onChange={handleImageChange}
              className={fileInputClass}
            />
            {clip && (
              <p className="text-xs text-zinc-400">
                Choosing an image removes the clip. A post has one or the
                other.
              </p>
            )}
            {imagePreviewUrl && (
              <div className="space-y-2">
                {/* A local preview of the chosen file, so next/image doesn't apply. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imagePreviewUrl}
                  alt="Preview of the selected image"
                  className="max-h-80 rounded-lg border border-[#292d34]"
                />
                <button
                  type="button"
                  onClick={removeImage}
                  className={removeButtonClass}
                >
                  Remove image
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'clip' && (
          <div className="space-y-3">
            <label htmlFor="clip" className="block text-sm text-zinc-400">
              Clip (optional): MP4 or WebM, up to 50 MB
            </label>
            <input
              id="clip"
              ref={clipInput}
              type="file"
              accept={Object.keys(CLIP_EXTENSIONS).join(',')}
              onChange={handleClipChange}
              className={fileInputClass}
            />
            {image && (
              <p className="text-xs text-zinc-400">
                Choosing a clip removes the image. A post has one or the
                other.
              </p>
            )}
            {clipPreviewUrl && (
              <div className="space-y-2">
                {/* A local preview of the chosen file. Its length is saved
                    with the clip. */}
                <video
                  src={clipPreviewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label="Preview of the selected clip"
                  onLoadedMetadata={(e) => {
                    const { duration } = e.currentTarget
                    setClipDuration(Number.isFinite(duration) ? duration : null)
                  }}
                  className="max-h-80 rounded-lg border border-[#292d34] bg-black"
                />
                <button
                  type="button"
                  onClick={removeClip}
                  className={removeButtonClass}
                >
                  Remove clip
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {communityId === '' && (
          <p className="mr-auto text-xs text-zinc-400">
            ♙ Select a community to post.
          </p>
        )}
        {loading && clip && (
          <p role="status" className="mr-auto text-xs text-zinc-400">
            Uploading your clip. This can take a minute.
          </p>
        )}
        <Link
          href="/"
          className="rounded-lg border border-[#30343b] px-4 py-2 text-sm hover:bg-[#171b22]"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded-lg bg-[#e9b74e] px-4 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Posting...' : 'Post'}
        </button>
      </div>
    </form>
  )
}

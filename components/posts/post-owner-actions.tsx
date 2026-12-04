'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { deletePost } from '@/lib/posts/actions'

type PostOwnerActionsProps = {
  postId: string
  /** Where to go once the post is gone: its community, or Home. */
  afterDeleteHref: string
}

/** Edit and Delete for a post. Render it only for the post's author. */
export function PostOwnerActions({
  postId,
  afterDeleteHref,
}: PostOwnerActionsProps) {
  const router = useRouter()

  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleDelete = async () => {
    setError(null)
    setDeleting(true)

    let failure: string | null = null
    try {
      const result = await deletePost(postId)
      if (!result.ok) failure = result.error
    } catch {
      failure = 'Your post could not be deleted. Please try again.'
    }

    if (failure) {
      setError(failure)
      setDeleting(false)
      return
    }

    // replace, so the Back button doesn't return to the deleted post.
    router.replace(afterDeleteHref)
    router.refresh()
  }

  if (!confirming) {
    return (
      <div className="flex items-center gap-4">
        <Link href={`/posts/${postId}/edit`} className="hover:text-white">
          Edit
        </Link>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="hover:text-red-400"
        >
          Delete
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <p className="text-zinc-300">
        Delete this post and its comments? This can&apos;t be undone.
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          // Focus starts on the safe choice.
          autoFocus
          onClick={() => {
            setConfirming(false)
            setError(null)
          }}
          disabled={deleting}
          className="rounded-lg border border-[#30343b] px-3 py-1.5 text-[#f4f1eb] hover:bg-[#171b22] disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="rounded-lg bg-red-500/90 px-3 py-1.5 font-semibold text-white hover:bg-red-500 disabled:opacity-60"
        >
          {deleting ? 'Deleting...' : 'Delete post'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

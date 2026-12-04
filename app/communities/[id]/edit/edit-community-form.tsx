'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  updateCommunityDescription,
  type UpdateCommunityDescriptionResult,
} from '@/lib/communities/actions'
import { MAX_COMMUNITY_DESCRIPTION_LENGTH } from '@/lib/communities/constants'

type EditCommunityFormProps = {
  communityId: string
  initialDescription: string
}

export default function EditCommunityForm({
  communityId,
  initialDescription,
}: EditCommunityFormProps) {
  const router = useRouter()

  const [description, setDescription] = useState(initialDescription)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSaving(true)

    let result: UpdateCommunityDescriptionResult
    try {
      result = await updateCommunityDescription({ communityId, description })
    } catch {
      result = {
        ok: false,
        error: 'The description could not be saved. Please try again.',
      }
    }

    if (!result.ok) {
      setErrorMsg(result.error)
      setSaving(false)
      return
    }

    // Stays in the saving state until the community page has loaded.
    router.push(`/communities/${communityId}`)
    router.refresh()
  }

  const changed = description.trim() !== initialDescription.trim()
  const canSave = changed && !saving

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

      <div className="rounded-xl border border-[#292d34] bg-[#101319] p-4">
        <label
          htmlFor="description"
          className="mb-2 block text-sm text-zinc-300"
        >
          Description
        </label>
        <textarea
          id="description"
          rows={6}
          maxLength={MAX_COMMUNITY_DESCRIPTION_LENGTH}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this community about?"
          className="w-full rounded-lg border border-[#282c34] bg-[#11151b] p-4 text-sm text-[#f4f1eb] placeholder-zinc-500 outline-none focus:border-[#e9b74e]"
        />
        <p className="mt-1 text-right text-xs text-zinc-500">
          {description.length}/{MAX_COMMUNITY_DESCRIPTION_LENGTH}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={`/communities/${communityId}`}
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

'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  createCommunity,
  type CreateCommunityResult,
} from '@/lib/communities/actions'
import {
  MAX_COMMUNITY_DESCRIPTION_LENGTH,
  MAX_COMMUNITY_NAME_LENGTH,
  MIN_COMMUNITY_NAME_LENGTH,
} from '@/lib/communities/constants'

export default function CreateCommunityForm() {
  const router = useRouter()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setCreating(true)

    let result: CreateCommunityResult
    try {
      result = await createCommunity({ name, description })
    } catch {
      result = {
        ok: false,
        error: 'Your community could not be created. Please try again.',
      }
    }

    if (!result.ok) {
      setErrorMsg(result.error)
      setCreating(false)
      return
    }

    // Opens the new community. Stays in the creating state until its page
    // has loaded.
    router.push(`/communities/${result.communityId}`)
    router.refresh()
  }

  const canCreate =
    name.trim().length >= MIN_COMMUNITY_NAME_LENGTH && !creating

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
        <div>
          <label htmlFor="name" className="mb-2 block text-sm text-zinc-300">
            Name
          </label>
          <div className="relative">
            <input
              id="name"
              type="text"
              required
              minLength={MIN_COMMUNITY_NAME_LENGTH}
              maxLength={MAX_COMMUNITY_NAME_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="For example: Valorant, Game Tutorials"
              aria-describedby="name-help"
              className={`${fieldClass} py-3 pl-4 pr-20`}
            />
            <span className="absolute inset-y-0 right-3 flex items-center text-xs text-zinc-500">
              {name.length}/{MAX_COMMUNITY_NAME_LENGTH}
            </span>
          </div>
          <p id="name-help" className="mt-2 text-xs text-zinc-500">
            At least {MIN_COMMUNITY_NAME_LENGTH} characters. The name
            can&apos;t be changed later.
          </p>
        </div>

        <div>
          <label
            htmlFor="description"
            className="mb-2 block text-sm text-zinc-300"
          >
            Description (optional)
          </label>
          <textarea
            id="description"
            rows={5}
            maxLength={MAX_COMMUNITY_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this community about?"
            className={`${fieldClass} p-4`}
          />
          <p className="mt-1 text-right text-xs text-zinc-500">
            {description.length}/{MAX_COMMUNITY_DESCRIPTION_LENGTH}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/communities"
          className="rounded-lg border border-[#30343b] px-4 py-2 text-sm hover:bg-[#171b22]"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={!canCreate}
          className="rounded-lg bg-[#e9b74e] px-4 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
        >
          {creating ? 'Creating...' : 'Create community'}
        </button>
      </div>
    </form>
  )
}

'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useLiveVoteCounts } from '@/components/votes/live-vote-counts'
import { setPostVote } from '@/lib/votes/actions'
import type { SetVoteResult, VoteCounts, VoteValue } from '@/lib/votes/types'

const SAVE_FAILED = 'Your vote could not be saved. Check your connection and try again.'

type Props = {
  postId: string
  upvoteCount: number
  downvoteCount: number
  /** The viewer's vote when the page loaded. */
  myVote: VoteValue | null
  /** False for signed-out visitors: clicking an arrow asks them to sign in. */
  canVote: boolean
  /** 'column' stacks the arrows for a vote column beside a post. */
  orientation?: 'row' | 'column'
  size?: 'sm' | 'md' | 'lg'
}

type TimedCounts = VoteCounts & { receivedAt: number }

/** The counts after the viewer's vote changes from `from` to `to`. */
function applyVote(
  counts: VoteCounts,
  from: VoteValue | null,
  to: VoteValue | null
): VoteCounts {
  return {
    upvoteCount: counts.upvoteCount - (from === 1 ? 1 : 0) + (to === 1 ? 1 : 0),
    downvoteCount:
      counts.downvoteCount - (from === -1 ? 1 : 0) + (to === -1 ? 1 : 0),
  }
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function VoteButtons({
  postId,
  upvoteCount,
  downvoteCount,
  myVote: initialVote,
  canVote,
  orientation = 'row',
  size = 'md',
}: Props) {
  const live = useLiveVoteCounts(postId)
  const [myVote, setMyVote] = useState<VoteValue | null>(initialVote)
  // Counts returned by the viewer's last saved vote.
  const [saved, setSaved] = useState<TimedCounts | null>(null)
  // Counts shown while a vote is saving.
  const [optimistic, setOptimistic] = useState<VoteCounts | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showSignIn, setShowSignIn] = useState(false)
  const [isPending, startTransition] = useTransition()

  // The newest of: the page's counts, the viewer's saved vote, and live updates.
  let latest: VoteCounts = { upvoteCount, downvoteCount }
  if (saved) latest = saved
  if (live && (!saved || live.receivedAt > saved.receivedAt)) latest = live
  const counts = isPending && optimistic ? optimistic : latest
  const score = counts.upvoteCount - counts.downvoteCount
  const breakdown = `${plural(counts.upvoteCount, 'upvote')}, ${plural(counts.downvoteCount, 'downvote')}`

  function vote(clicked: VoteValue) {
    if (!canVote) {
      setShowSignIn(true)
      return
    }
    if (isPending) return

    const previousVote = myVote
    // Clicking the selected arrow again removes the vote.
    const nextVote = myVote === clicked ? null : clicked

    setError(null)
    setMyVote(nextVote)
    setOptimistic(applyVote(counts, previousVote, nextVote))

    startTransition(async () => {
      let result: SetVoteResult
      try {
        result = await setPostVote(postId, nextVote ?? 0)
      } catch {
        // The request itself failed, for example while offline.
        result = { ok: false, error: SAVE_FAILED }
      }
      if (result.ok) {
        setSaved({
          upvoteCount: result.upvoteCount,
          downvoteCount: result.downvoteCount,
          receivedAt: Date.now(),
        })
      } else {
        setMyVote(previousVote)
        setError(result.error)
      }
      setOptimistic(null)
    })
  }

  const column = orientation === 'column'
  const arrow = `flex items-center justify-center rounded transition hover:bg-[#1b1f26] disabled:cursor-wait ${
    size === 'lg' ? 'h-9 w-9 text-lg' : size === 'sm' ? 'h-5 w-6 text-xs' : 'h-7 w-7'
  }`

  return (
    <div className={`flex flex-col gap-1 ${column ? 'relative items-center' : ''}`}>
      <div className={`flex items-center ${column ? 'flex-col gap-0.5' : 'gap-1'}`}>
        <button
          type="button"
          onClick={() => vote(1)}
          disabled={isPending}
          aria-pressed={myVote === 1}
          aria-label={myVote === 1 ? 'Remove upvote' : 'Upvote'}
          className={`${arrow} ${myVote === 1 ? 'text-[#e9b74e]' : 'text-zinc-400 hover:text-white'}`}
        >
          ▲
        </button>
        <span
          title={breakdown}
          aria-label={`Score ${score}: ${breakdown}`}
          className={`min-w-6 text-center font-semibold ${size === 'lg' ? 'text-base' : size === 'sm' ? 'text-xs leading-4' : 'text-sm'} ${
            myVote === 1
              ? 'text-[#e9b74e]'
              : myVote === -1
                ? 'text-sky-400'
                : 'text-zinc-200'
          }`}
        >
          {score}
        </span>
        <button
          type="button"
          onClick={() => vote(-1)}
          disabled={isPending}
          aria-pressed={myVote === -1}
          aria-label={myVote === -1 ? 'Remove downvote' : 'Downvote'}
          className={`${arrow} ${myVote === -1 ? 'text-sky-400' : 'text-zinc-400 hover:text-white'}`}
        >
          ▼
        </button>
      </div>

      {error && (
        <p role="alert" className={`text-xs text-red-400 ${column ? 'absolute left-full top-0 z-10 ml-2 w-48 rounded-lg border border-[#292d34] bg-[#101319] p-2' : ''}`}>
          {error}
        </p>
      )}
      {showSignIn && (
        <p role="status" className={`text-xs text-zinc-400 ${column ? 'absolute left-full top-0 z-10 ml-2 w-48 rounded-lg border border-[#292d34] bg-[#101319] p-2' : ''}`}>
          <Link href="/login" className="text-[#e9c980] hover:underline">
            Sign in
          </Link>{' '}
          or{' '}
          <Link href="/signup" className="text-[#e9c980] hover:underline">
            create an account
          </Link>{' '}
          to vote.
        </p>
      )}
    </div>
  )
}

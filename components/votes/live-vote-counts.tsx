'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import type { Tables } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/client'
import type { VoteCounts } from '@/lib/votes/types'

/** Counts from Realtime, with when they arrived, so newer counts win. */
export type LiveCounts = VoteCounts & { receivedAt: number }

type PostCountsRow = Pick<Tables<'posts'>, 'id' | 'upvote_count' | 'downvote_count'>

// Realtime accepts at most 100 values in an `in` filter.
const MAX_POSTS = 100

const LiveVoteCountsContext = createContext<Record<string, LiveCounts>>({})

/**
 * Listens for vote-count changes on the given posts with one Realtime channel,
 * and shares them with the VoteButtons inside it. Counts only arrive once
 * posts is in the supabase_realtime publication.
 */
export function LiveVoteCounts({
  postIds,
  children,
}: {
  postIds: string[]
  children: React.ReactNode
}) {
  const [counts, setCounts] = useState<Record<string, LiveCounts>>({})
  // A stable key, so the channel only reopens when the posts on screen change.
  const idsKey = [...new Set(postIds)].sort().slice(0, MAX_POSTS).join(',')

  useEffect(() => {
    if (!idsKey) return

    const supabase = createClient()
    const channel = supabase
      .channel(`post-votes:${crypto.randomUUID()}`)
      .on<PostCountsRow>(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'posts',
          filter: `id=in.(${idsKey})`,
        },
        (payload) => {
          const { id, upvote_count, downvote_count } = payload.new
          setCounts((prev) => ({
            ...prev,
            [id]: {
              upvoteCount: upvote_count,
              downvoteCount: downvote_count,
              receivedAt: Date.now(),
            },
          }))
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [idsKey])

  return (
    <LiveVoteCountsContext.Provider value={counts}>
      {children}
    </LiveVoteCountsContext.Provider>
  )
}

/** The latest live counts for a post, or undefined if none have arrived. */
export function useLiveVoteCounts(postId: string): LiveCounts | undefined {
  return useContext(LiveVoteCountsContext)[postId]
}

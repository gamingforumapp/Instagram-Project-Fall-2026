'use server'

import { isUuid } from '@/lib/communities/ids'
import { createClient } from '@/lib/supabase/server'
import type { SetVoteResult } from '@/lib/votes/types'

// Postgres codes: the row already exists, and the post doesn't exist.
const UNIQUE_VIOLATION = '23505'
const FOREIGN_KEY_VIOLATION = '23503'

const SAVE_FAILED = 'Your vote could not be saved. Please try again.'
const POST_GONE = 'This post no longer exists.'

/**
 * Sets the signed-in user's vote on a post: 1 (upvote), -1 (downvote), or 0
 * (remove the vote). Returns the post's new counts.
 */
export async function setPostVote(
  postId: string,
  value: number
): Promise<SetVoteResult> {
  if (!isUuid(postId)) return { ok: false, error: POST_GONE }
  if (value !== 1 && value !== -1 && value !== 0) {
    return { ok: false, error: SAVE_FAILED }
  }

  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) return { ok: false, error: 'Sign in to vote.' }

  if (value === 0) {
    // Removing a vote that isn't there is fine: the end result is the same.
    const { error } = await supabase
      .from('post_votes')
      .delete()
      .eq('user_id', userId)
      .eq('post_id', postId)
    if (error) {
      console.error('[setPostVote] delete', error.message)
      return { ok: false, error: SAVE_FAILED }
    }
  } else {
    // Users may only update a vote's value, so change an existing vote first,
    // and add a new one only if there wasn't one.
    const updateVote = () =>
      supabase
        .from('post_votes')
        .update({ value })
        .eq('user_id', userId)
        .eq('post_id', postId)
        .select('post_id')

    const updated = await updateVote()
    if (updated.error) {
      console.error('[setPostVote] update', updated.error.message)
      return { ok: false, error: SAVE_FAILED }
    }

    if (updated.data.length === 0) {
      const inserted = await supabase
        .from('post_votes')
        .insert({ user_id: userId, post_id: postId, value })

      if (inserted.error?.code === FOREIGN_KEY_VIOLATION) {
        return { ok: false, error: POST_GONE }
      }
      if (inserted.error?.code === UNIQUE_VIOLATION) {
        // Another request (such as a second tab) added the vote first.
        const retried = await updateVote()
        if (retried.error) {
          console.error('[setPostVote] retry', retried.error.message)
          return { ok: false, error: SAVE_FAILED }
        }
      } else if (inserted.error) {
        console.error('[setPostVote] insert', inserted.error.message)
        return { ok: false, error: SAVE_FAILED }
      }
    }
  }

  // The trigger on post_votes has updated the counts by now.
  const { data: post, error } = await supabase
    .from('posts')
    .select('upvote_count, downvote_count')
    .eq('id', postId)
    .maybeSingle()

  if (error) {
    console.error('[setPostVote] counts', error.message)
    return { ok: false, error: SAVE_FAILED }
  }
  if (!post) return { ok: false, error: POST_GONE }

  return {
    ok: true,
    upvoteCount: post.upvote_count,
    downvoteCount: post.downvote_count,
  }
}

import 'server-only'

import { createClient } from '@/lib/supabase/server'
import type { MyVotes } from '@/lib/votes/types'

/**
 * The signed-in viewer's votes on the given posts. Users can only read their
 * own votes, so a signed-out visitor gets none. On an error this returns no
 * votes: the arrows just aren't highlighted.
 */
export async function getMyVotes(postIds: string[]): Promise<MyVotes> {
  if (postIds.length === 0) return {}

  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) return {}

  const { data, error } = await supabase
    .from('post_votes')
    .select('post_id, value')
    .eq('user_id', userId)
    .in('post_id', postIds)

  if (error) {
    console.error('[getMyVotes]', error.message)
    return {}
  }

  const votes: MyVotes = {}
  for (const vote of data) {
    if (vote.value === 1 || vote.value === -1) votes[vote.post_id] = vote.value
  }
  return votes
}

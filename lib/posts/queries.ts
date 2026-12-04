import 'server-only'

import type { FeedPost } from '@/lib/posts/feed'
import { createClient } from '@/lib/supabase/server'
import { mediaUrl } from '@/lib/storage/media-url'

export type PostDetail = Omit<FeedPost, 'commentCount'> & {
  /** Used to tag the author's own comments. Null for a deleted account. */
  author_id: string | null
}

/**
 * One post with its author and community. Spoiler and NSFW posts count as not
 * found until the blur from issue #10 exists, the same as the feeds leave them out.
 */
export async function getPost(
  id: string
): Promise<
  | { status: 'ok'; post: PostDetail }
  | { status: 'not_found' }
  | { status: 'error' }
> {
  const supabase = await createClient()

  // posts reach profiles and communities in more than one way, so both links
  // are named.
  const { data, error } = await supabase
    .from('posts')
    .select(
      'id, title, content, created_at, upvote_count, downvote_count, image_path, author_id, author:profiles!posts_author_id_fkey(username, display_name, avatar_url), community:communities!posts_community_id_fkey(id, name), clip:clips!clips_post_id_fkey(storage_path)'
    )
    .eq('id', id)
    .eq('is_nsfw', false)
    .eq('is_spoiler', false)
    .maybeSingle()

  if (error) {
    console.error('[getPost]', error.message)
    return { status: 'error' }
  }
  if (!data) return { status: 'not_found' }

  const { image_path, clip, ...post } = data
  return {
    status: 'ok',
    post: {
      ...post,
      imageUrl: image_path
        ? mediaUrl(image_path)
        : null,
      clipUrl: clip ? mediaUrl(clip.storage_path) : null,
    },
  }
}

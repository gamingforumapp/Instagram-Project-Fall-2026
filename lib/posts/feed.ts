// Shared by every feed (home, community, profile). Server and browser code both
// use these, so this file has no server imports.
import type { Tables } from '@/lib/database.types'
import { mediaUrl } from '@/lib/storage/media-url'

/**
 * The columns every feed loads. posts reaches profiles and communities in more
 * than one way, so each link names its foreign key.
 */
export const FEED_POST_SELECT =
  'id, title, content, created_at, upvote_count, downvote_count, image_path, author:profiles!posts_author_id_fkey(username, display_name, avatar_url), community:communities!posts_community_id_fkey(id, name), clip:clips!clips_post_id_fkey(storage_path), comments!comments_post_id_fkey(count)'

export type PostAuthor = Pick<
  Tables<'profiles'>,
  'username' | 'display_name' | 'avatar_url'
>

export type PostCommunity = Pick<Tables<'communities'>, 'id' | 'name'>

export type FeedPost = Pick<
  Tables<'posts'>,
  'id' | 'title' | 'content' | 'created_at' | 'upvote_count' | 'downvote_count'
> & {
  /** Null after the author deleted their account and kept their posts. */
  author: PostAuthor | null
  /** Null for a post on the author's profile. */
  community: PostCommunity | null
  imageUrl: string | null
  /** The post's video. A post has an image or a clip, not both. */
  clipUrl: string | null
  /** Comments that haven't been deleted. */
  commentCount: number
}

type FeedPostRow = Pick<
  Tables<'posts'>,
  | 'id'
  | 'title'
  | 'content'
  | 'created_at'
  | 'upvote_count'
  | 'downvote_count'
  | 'image_path'
> & {
  author: PostAuthor | null
  community: PostCommunity | null
  clip: Pick<Tables<'clips'>, 'storage_path'> | null
  comments: { count: number }[]
}

/** Turns a row loaded with FEED_POST_SELECT into a FeedPost. */
export function toFeedPost({
  image_path,
  clip,
  comments,
  ...post
}: FeedPostRow): FeedPost {
  return {
    ...post,
    imageUrl: image_path ? mediaUrl(image_path) : null,
    clipUrl: clip ? mediaUrl(clip.storage_path) : null,
    commentCount: comments[0]?.count ?? 0,
  }
}

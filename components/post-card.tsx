import Link from 'next/link'
import type { ReactNode } from 'react'
import { VoteButtons } from '@/components/votes/vote-buttons'
import type { Tables } from '@/lib/database.types'
import type { VoteValue } from '@/lib/votes/types'

export type FeedPost = Pick<
  Tables<'posts'>,
  'id' | 'title' | 'content' | 'created_at' | 'upvote_count' | 'downvote_count'
> & {
  imageUrl: string | null
  /** Comments that haven't been deleted. */
  commentCount: number
}

// A fixed locale and time zone, so the server and the browser render the same
// date and React doesn't report a hydration mismatch.
const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export default function PostCard({
  post,
  meta = 'Public post',
  action,
  myVote = null,
  canVote = false,
}: {
  post: FeedPost
  meta?: string
  action?: ReactNode
  /** The viewer's vote on this post. */
  myVote?: VoteValue | null
  /** False for signed-out visitors: the arrows ask them to sign in. */
  canVote?: boolean
}) {
  return (
    <article className="rounded-xl border border-[#292d34] bg-[#101319] p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">
            <Link href={`/posts/${post.id}`} className="hover:underline">
              {post.title}
            </Link>
          </h3>
          <p className="mt-1 text-xs text-zinc-500">
            {meta} · {dateFormat.format(new Date(post.created_at))}
          </p>
        </div>
        {action}
      </div>
      <p className="mt-5 whitespace-pre-wrap text-sm text-zinc-300">
        {post.content}
      </p>
      {post.imageUrl && (
        // A user upload in the public R2 media bucket. next/image
        // would need the media host added to next.config.ts.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.imageUrl}
          alt={`Image from the post: ${post.title}`}
          loading="lazy"
          className="mt-4 max-h-96 rounded-lg border border-[#292d34]"
        />
      )}
      <div className="mt-6 flex flex-wrap items-start gap-5 border-t border-[#23262b] pt-4 text-xs text-zinc-400">
        <VoteButtons
          postId={post.id}
          upvoteCount={post.upvote_count}
          downvoteCount={post.downvote_count}
          myVote={myVote}
          canVote={canVote}
        />
        <Link
          href={`/posts/${post.id}#comments`}
          className="py-1.5 hover:text-white"
        >
          ◯ {post.commentCount} comment{post.commentCount === 1 ? '' : 's'}
        </Link>
      </div>
    </article>
  )
}

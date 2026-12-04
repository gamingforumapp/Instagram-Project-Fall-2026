import Link from 'next/link'
import {
  authorName,
  formatPostDate,
  PostByline,
} from '@/components/posts/post-byline'
import { VoteButtons } from '@/components/votes/vote-buttons'
import type { FeedPost } from '@/lib/posts/feed'
import type { VoteValue } from '@/lib/votes/types'

export type { FeedPost } from '@/lib/posts/feed'

export type PostCardVariant = 'card' | 'compact'

type PostCardProps = {
  post: FeedPost
  /** 'compact' shows one row per post. */
  variant?: PostCardVariant
  /** Hide the community chip, e.g. on that community's own page. */
  showCommunity?: boolean
  /** Hide the author, e.g. on the author's own profile. */
  showAuthor?: boolean
  /** Profiles are for signed-in users, so only they get author links. */
  canViewProfiles?: boolean
  /** The viewer's vote on this post. */
  myVote?: VoteValue | null
  /** False for signed-out visitors: the arrows ask them to sign in. */
  canVote?: boolean
}

function commentLabel(count: number) {
  return `${count} comment${count === 1 ? '' : 's'}`
}

export default function PostCard({
  post,
  variant = 'card',
  showCommunity = true,
  showAuthor = true,
  canViewProfiles = false,
  myVote = null,
  canVote = false,
}: PostCardProps) {
  const votes = (
    <VoteButtons
      size={variant === 'compact' ? 'sm' : 'md'}
      postId={post.id}
      upvoteCount={post.upvote_count}
      downvoteCount={post.downvote_count}
      myVote={myVote}
      canVote={canVote}
      orientation="column"
    />
  )

  if (variant === 'compact') {
    const meta = [
      showCommunity && post.community ? post.community.name : null,
      showAuthor ? authorName(post.author) : null,
      formatPostDate(post.created_at),
      commentLabel(post.commentCount),
    ].filter(Boolean)

    return (
      <article className="flex items-center gap-3 rounded-xl border border-[#292d34] bg-[#101319] px-3 py-2">
        {votes}
        <Link
          href={`/posts/${post.id}`}
          tabIndex={-1}
          aria-hidden="true"
          className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#292d34] bg-[#0b0d11] text-zinc-600"
        >
          {post.imageUrl ? (
            // A user upload in the public R2 media bucket. next/image would
            // need the media host added to next.config.ts.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.imageUrl}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : post.clipUrl ? (
            <span className="text-base">▶</span>
          ) : (
            <span className="text-lg">≡</span>
          )}
        </Link>
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">
            <Link href={`/posts/${post.id}`} className="hover:underline">
              {post.title}
            </Link>
          </h3>
          <p className="truncate text-xs text-zinc-500">{meta.join(' · ')}</p>
        </div>
      </article>
    )
  }

  return (
    <article className="flex rounded-xl border border-[#292d34] bg-[#101319]">
      <div className="flex w-12 shrink-0 justify-center border-r border-[#23262b] py-3">
        {votes}
      </div>
      <div className="min-w-0 flex-1 p-4">
        <PostByline
          author={post.author}
          community={post.community}
          createdAt={post.created_at}
          showCommunity={showCommunity}
          showAuthor={showAuthor}
          canViewProfiles={canViewProfiles}
        />
        <h3 className="mt-2 break-words font-semibold">
          <Link href={`/posts/${post.id}`} className="hover:underline">
            {post.title}
          </Link>
        </h3>
        {post.content && (
          <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm text-zinc-300">
            {post.content}
          </p>
        )}
        {post.imageUrl && (
          <Link
            href={`/posts/${post.id}`}
            className="mt-3 block aspect-video overflow-hidden rounded-lg border border-[#292d34] bg-[#0b0d11]"
          >
            {/* A user upload in the public R2 media bucket. next/image would
                need the media host added to next.config.ts. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.imageUrl}
              alt={`Image from the post: ${post.title}`}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </Link>
        )}
        {post.clipUrl && (
          <div className="mt-3 aspect-video overflow-hidden rounded-lg border border-[#292d34] bg-black">
            {/* A user upload in the public R2 media bucket. Only the first
                part loads until the reader presses play. */}
            <video
              src={post.clipUrl}
              controls
              playsInline
              preload="metadata"
              aria-label={`Clip from the post: ${post.title}`}
              className="h-full w-full object-contain"
            />
          </div>
        )}
        <div className="mt-3 text-xs text-zinc-400">
          <Link href={`/posts/${post.id}#comments`} className="hover:text-white">
            ◯ {commentLabel(post.commentCount)}
          </Link>
        </div>
      </div>
    </article>
  )
}

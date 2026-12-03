import Link from 'next/link'
import { Avatar } from '@/components/avatar'
import type { PostAuthor, PostCommunity } from '@/lib/posts/feed'

// A fixed locale and time zone, so the server and the browser render the same
// date and React doesn't report a hydration mismatch.
const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export function formatPostDate(createdAt: string) {
  return dateFormat.format(new Date(createdAt))
}

/** The author's display name, or a placeholder for a deleted account. */
export function authorName(author: PostAuthor | null) {
  if (!author) return '[deleted]'
  return author.username ? `@${author.username}` : author.display_name || 'Unknown gamer'
}

/** The line above a post's title: community, author, and date. */
export function PostByline({
  author,
  community,
  createdAt,
  showCommunity = true,
  showAuthor = true,
  canViewProfiles = false,
}: {
  author: PostAuthor | null
  community: PostCommunity | null
  createdAt: string
  showCommunity?: boolean
  showAuthor?: boolean
  /** Profiles are for signed-in users, so only they get a link. */
  canViewProfiles?: boolean
}) {
  const name = authorName(author)

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
      {showCommunity && community && (
        <Link
          href={`/communities/${community.id}`}
          className="max-w-48 truncate rounded bg-[#211b12] px-2 py-0.5 text-[11px] text-[#e9c980] hover:underline"
        >
          {community.name}
        </Link>
      )}
      {showAuthor && (
        <span className="flex min-w-0 items-center gap-1.5">
          <Avatar url={author?.avatar_url} name={name} />
          {canViewProfiles && author?.username ? (
            <Link
              href={`/profile/${author.username}`}
              className="truncate font-medium text-zinc-300 hover:text-[#e9c980] hover:underline"
            >
              {name}
            </Link>
          ) : (
            <span className="truncate font-medium text-zinc-300">{name}</span>
          )}
        </span>
      )}
      <span>{formatPostDate(createdAt)}</span>
    </div>
  )
}

import Link from 'next/link'
import { notFound } from 'next/navigation'
import PostCard from '@/components/post-card'
import { SiteHeader } from '@/components/site-header'
import { LiveVoteCounts } from '@/components/votes/live-vote-counts'
import { isUuid } from '@/lib/communities/ids'
import {
  getCommunity,
  getCommunityPosts,
  getMembershipRole,
  getViewer,
  type CommunityPostSort,
  type MembershipRole,
} from '@/lib/communities/queries'
import { getMyVotes } from '@/lib/votes/queries'
import type { MyVotes } from '@/lib/votes/types'
import JoinButton from './join-button'

export const dynamic = 'force-dynamic'

// UTC so the server and browser agree, the same as the homepage.
const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

interface CommunityPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ sort?: string | string[] }>
}

const SORT_LABELS: Record<CommunityPostSort, string> = {
  new: 'New',
  top: 'Top',
}

export default async function CommunityPage({
  params,
  searchParams,
}: CommunityPageProps) {
  const [{ id }, { sort: sortParam }] = await Promise.all([params, searchParams])
  if (!isUuid(id)) notFound()

  // Anything other than ?sort=top shows the newest posts first.
  const sort: CommunityPostSort = sortParam === 'top' ? 'top' : 'new'

  const [viewer, communityResult, postsResult] = await Promise.all([
    getViewer(),
    getCommunity(id),
    getCommunityPosts(id, sort),
  ])

  if (communityResult.status === 'not_found') notFound()

  if (communityResult.status === 'error') {
    return (
      <Shell viewer={viewer}>
        <p className="rounded-xl border border-[#292d34] p-6 text-sm text-zinc-400">
          This community could not be loaded right now. Please refresh the page.
        </p>
      </Shell>
    )
  }

  const { community } = communityResult
  const [role, myVotes]: [MembershipRole, MyVotes] = viewer
    ? await Promise.all([
        getMembershipRole(community.id, viewer.userId),
        postsResult.ok ? getMyVotes(postsResult.posts.map((p) => p.id)) : {},
      ])
    : [null, {}]

  return (
    <Shell viewer={viewer}>
      <Link href="/communities" className="text-sm text-zinc-400 hover:text-white">
        ← All communities
      </Link>

      <section className="mt-5 flex flex-wrap items-start justify-between gap-5 rounded-xl border border-[#292d34] bg-gradient-to-br from-[#20242b] to-[#0b0d11] p-6">
        <div className="min-w-0 max-w-2xl">
          <span className="rounded bg-[#211b12] px-2 py-1 text-[10px] text-[#e9c980]">
            {community.game?.name ?? 'TOPIC'}
          </span>
          <h1 className="mt-4 text-3xl font-semibold">{community.name}</h1>
          <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">
            {community.description || 'Public gaming community'}
          </p>
          <p className="mt-3 text-xs text-zinc-500">
            Created {dateFormat.format(new Date(community.created_at))}
          </p>
        </div>

        {!viewer ? (
          <Link
            href="/login"
            className="rounded-lg bg-[#e9b74e] px-4 py-2 text-sm font-semibold text-black"
          >
            Sign in to join
          </Link>
        ) : role === 'owner' ? (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="rounded-lg border border-[#30343b] px-4 py-2 text-sm text-[#e9c980]">
              You own this community
            </span>
            <Link
              href={`/communities/${community.id}/edit`}
              className="text-xs text-zinc-400 hover:text-white hover:underline"
            >
              Edit description
            </Link>
          </div>
        ) : (
          <JoinButton communityId={community.id} isMember={role !== null} />
        )}
      </section>

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Posts</h2>
          <div className="flex flex-wrap items-center gap-3">
            <nav
              aria-label="Sort posts"
              className="flex rounded-lg border border-[#292d34] p-0.5 text-xs"
            >
              {(Object.keys(SORT_LABELS) as CommunityPostSort[]).map((option) => (
                <Link
                  key={option}
                  href={
                    option === 'top'
                      ? `/communities/${community.id}?sort=top`
                      : `/communities/${community.id}`
                  }
                  // Keeps the reader where they are in the list.
                  scroll={false}
                  aria-current={sort === option ? 'true' : undefined}
                  className={
                    sort === option
                      ? 'rounded-md bg-[#211b12] px-2.5 py-1.5 text-[#e9c980]'
                      : 'rounded-md px-2.5 py-1.5 text-zinc-400 hover:text-white'
                  }
                >
                  {SORT_LABELS[option]}
                </Link>
              ))}
            </nav>
            {role !== null && (
              <Link
                href="/posts/new"
                className="rounded-lg border border-[#30343b] px-3 py-2 text-sm hover:bg-[#171b22]"
              >
                Create post
              </Link>
            )}
          </div>
        </div>

        {!postsResult.ok ? (
          <p className="rounded-xl border border-[#292d34] p-6 text-sm text-zinc-400">
            Posts could not be loaded right now. Please refresh the page.
          </p>
        ) : postsResult.posts.length === 0 ? (
          <p className="rounded-xl border border-[#292d34] p-6 text-sm text-zinc-400">
            No posts in this community yet.
            {role === null && viewer ? ' Join it to be the first to post.' : ''}
          </p>
        ) : (
          <LiveVoteCounts postIds={postsResult.posts.map((p) => p.id)}>
            <div className="space-y-3">
              {postsResult.posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  showCommunity={false}
                  canViewProfiles={Boolean(viewer)}
                  myVote={myVotes[post.id] ?? null}
                  canVote={Boolean(viewer)}
                />
              ))}
            </div>
          </LiveVoteCounts>
        )}
      </section>
    </Shell>
  )
}

function Shell({
  viewer,
  children,
}: {
  viewer: { displayName: string } | null
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-[#07090b] text-[#f4f1eb]">
      <SiteHeader active="communities" viewer={viewer} />
      <main className="mx-auto max-w-6xl px-5 py-9">{children}</main>
    </div>
  )
}

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { isUuid } from '@/lib/communities/ids'
import {
  getCommunity,
  getMembershipRole,
  getViewer,
} from '@/lib/communities/queries'
import EditCommunityForm from './edit-community-form'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Edit community | Faction',
}

interface EditCommunityPageProps {
  params: Promise<{ id: string }>
}

export default async function EditCommunityPage({
  params,
}: EditCommunityPageProps) {
  const { id } = await params
  // Community ids are UUIDs, so anything else can't exist.
  if (!isUuid(id)) notFound()

  // getViewer checks the session with getClaims.
  const viewer = await getViewer()
  if (!viewer) {
    redirect(`/login?next=/communities/${id}/edit`)
  }

  const communityResult = await getCommunity(id)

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
  // Only the owner can edit a community. Everyone else gets the not-found page.
  const role = await getMembershipRole(community.id, viewer.userId)
  if (role !== 'owner') notFound()

  return (
    <Shell viewer={viewer}>
      <Link
        href={`/communities/${community.id}`}
        className="text-sm text-zinc-400 hover:text-white"
      >
        ← Back to {community.name}
      </Link>

      <h1 className="mt-5 text-3xl font-semibold tracking-tight">
        Edit community
      </h1>
      <p className="mt-2 text-sm text-zinc-400">
        <span className="text-[#e9c980]">◎ {community.name}</span>
        <span className="text-zinc-500"> · The name can&apos;t be changed.</span>
      </p>

      <EditCommunityForm
        communityId={community.id}
        initialDescription={community.description ?? ''}
      />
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
      <main className="mx-auto max-w-3xl px-5 py-9">{children}</main>
    </div>
  )
}

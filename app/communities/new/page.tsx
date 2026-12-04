import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { getViewer } from '@/lib/communities/queries'
import CreateCommunityForm from './create-community-form'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Create community | Faction',
}

export default async function CreateCommunityPage() {
  // getViewer checks the session with getClaims.
  const viewer = await getViewer()
  if (!viewer) {
    redirect('/login?next=/communities/new')
  }

  return (
    <div className="min-h-screen bg-[#07090b] text-[#f4f1eb]">
      <SiteHeader active="communities" viewer={viewer} />

      <main className="mx-auto max-w-3xl px-5 py-9">
        <Link
          href="/communities"
          className="text-sm text-zinc-400 hover:text-white"
        >
          ← All communities
        </Link>

        <p className="mb-2 mt-5 text-xs font-semibold tracking-wider text-[#e9b74e]">
          START YOUR FACTION
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Create community
        </h1>
        <p className="mt-3 max-w-xl text-sm text-zinc-400">
          You&apos;ll be the owner of the community, and you can post in it
          right away.
        </p>

        <CreateCommunityForm />
      </main>
    </div>
  )
}

import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { isUuid } from '@/lib/communities/ids'
import { getViewer } from '@/lib/communities/queries'
import { getPost } from '@/lib/posts/queries'
import EditPostForm from './edit-post-form'

export const dynamic = 'force-dynamic'

interface EditPostPageProps {
  params: Promise<{ id: string }>
}

export default async function EditPostPage({ params }: EditPostPageProps) {
  const { id } = await params
  // Post ids are UUIDs, so anything else can't exist.
  if (!isUuid(id)) notFound()

  // getViewer checks the session with getClaims.
  const viewer = await getViewer()
  if (!viewer) {
    redirect(`/login?next=/posts/${id}/edit`)
  }

  const postResult = await getPost(id)

  if (postResult.status === 'not_found') notFound()

  if (postResult.status === 'error') {
    return (
      <Shell viewer={viewer}>
        <p className="rounded-xl border border-[#292d34] p-6 text-sm text-zinc-400">
          This post could not be loaded right now. Please refresh the page.
        </p>
      </Shell>
    )
  }

  const { post } = postResult
  // Only the author can edit a post. Everyone else gets the not-found page.
  if (post.author_id !== viewer.userId) notFound()

  return (
    <Shell viewer={viewer}>
      <Link
        href={`/posts/${post.id}`}
        className="text-sm text-zinc-400 hover:text-white"
      >
        ← Back to post
      </Link>

      <h1 className="mt-5 text-3xl font-semibold tracking-tight">Edit post</h1>
      {post.community && (
        <p className="mt-2 text-xs text-zinc-500">
          Posted in{' '}
          <span className="text-[#e9c980]">◎ {post.community.name}</span>
        </p>
      )}

      <EditPostForm
        postId={post.id}
        initialTitle={post.title}
        initialContent={post.content}
        imageUrl={post.imageUrl}
        clipUrl={post.clipUrl}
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
      <SiteHeader viewer={viewer} />
      <main className="mx-auto max-w-3xl px-5 py-9">{children}</main>
      <SiteFooter viewer={viewer} />
    </div>
  )
}

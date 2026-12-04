'use server'

import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/communities/ids'
import { createClient } from '@/lib/supabase/server'
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH } from '@/lib/posts/constants'
import { isOwnImageKey } from '@/lib/posts/image-key'
import { deleteObject } from '@/lib/storage/r2'

export type CreatePostInput = {
  communityId: string
  title: string
  content: string
  imagePath: string | null
}

export type UpdatePostInput = {
  postId: string
  title: string
  content: string
}

export type PostActionResult = { ok: true } | { ok: false; error: string }
export type CreatePostResult =
  | { ok: true; postId: string }
  | { ok: false; error: string }

// The checks a new post and an edited post share. Returns the trimmed title,
// or the message to show the author.
function checkPostText(
  title: string,
  content: string
): { ok: true; title: string } | { ok: false; error: string } {
  if (typeof title !== 'string' || typeof content !== 'string') {
    return { ok: false, error: 'Your post could not be saved. Please try again.' }
  }

  const trimmed = title.trim()
  if (!trimmed) {
    return { ok: false, error: 'Please add a title.' }
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Titles can be up to ${MAX_TITLE_LENGTH} characters.`,
    }
  }
  if (content.length > MAX_CONTENT_LENGTH) {
    return {
      ok: false,
      error: `Body text can be up to ${MAX_CONTENT_LENGTH} characters.`,
    }
  }
  return { ok: true, title: trimmed }
}

export async function createPost(
  input: CreatePostInput
): Promise<CreatePostResult> {
  const supabase = await createClient()

  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) {
    return { ok: false, error: 'Please log in to create a post.' }
  }

  const text = checkPostText(input.title, input.content)
  if (!text.ok) return text

  if (!input.communityId) {
    return { ok: false, error: 'Please select a community.' }
  }
  if (input.imagePath && !isOwnImageKey(userId, input.imagePath)) {
    return { ok: false, error: 'That image could not be attached.' }
  }

  const { data: membership } = await supabase
    .from('community_members')
    .select('community_id')
    .eq('user_id', userId)
    .eq('community_id', input.communityId)
    .maybeSingle()

  if (!membership) {
    return { ok: false, error: 'Join this community before posting in it.' }
  }

  // The new post's id is read back, so the form can open the post.
  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_id: userId,
      community_id: input.communityId,
      title: text.title,
      content: input.content,
      image_path: input.imagePath,
    })
    .select('id')
    .single()

  if (error || !data) {
    return { ok: false, error: 'Your post could not be saved. Please try again.' }
  }

  return { ok: true, postId: data.id }
}

/** Changes the title and body text of the signed-in user's own post. */
export async function updatePost(
  input: UpdatePostInput
): Promise<PostActionResult> {
  const supabase = await createClient()

  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) {
    return { ok: false, error: 'Please log in to edit your post.' }
  }

  if (typeof input.postId !== 'string' || !isUuid(input.postId)) {
    return { ok: false, error: 'That post could not be found.' }
  }

  const text = checkPostText(input.title, input.content)
  if (!text.ok) return text

  // Matches only the author's own post. The database policy applies the same
  // rule. No row back means there was nothing of theirs to change.
  const { data, error } = await supabase
    .from('posts')
    .update({ title: text.title, content: input.content })
    .eq('id', input.postId)
    .eq('author_id', userId)
    .select('id')
    .maybeSingle()

  if (error || !data) {
    return { ok: false, error: 'Your post could not be saved. Please try again.' }
  }

  revalidatePath(`/posts/${input.postId}`)
  return { ok: true }
}

/**
 * Deletes the signed-in user's own post. The database removes the post's
 * comments and votes with it, and its image is removed from storage.
 */
export async function deletePost(postId: string): Promise<PostActionResult> {
  const supabase = await createClient()

  // getUser, not getClaims, because this deletes data.
  const { data: userData } = await supabase.auth.getUser()
  const userId = userData.user?.id
  if (!userId) {
    return { ok: false, error: 'Please log in to delete your post.' }
  }

  if (typeof postId !== 'string' || !isUuid(postId)) {
    return { ok: false, error: 'That post could not be found.' }
  }

  // Matches only the author's own post, as in updatePost.
  const { data, error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', userId)
    .select('image_path')
    .maybeSingle()

  if (error || !data) {
    return {
      ok: false,
      error: 'Your post could not be deleted. Please try again.',
    }
  }

  // The post is gone either way, so a file that couldn't be removed is only
  // logged.
  if (data.image_path && isOwnImageKey(userId, data.image_path)) {
    try {
      if (!(await deleteObject(data.image_path))) {
        console.error('[deletePost]', 'R2 delete failed')
      }
    } catch (deleteError) {
      console.error('[deletePost]', deleteError)
    }
  }

  // No revalidatePath here. It would re-render the page the author is on,
  // which is the post that no longer exists, before the browser moves on.
  // PostOwnerActions leaves the page and refreshes instead.
  return { ok: true }
}

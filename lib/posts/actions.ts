'use server'

import { revalidatePath } from 'next/cache'
import { isUuid } from '@/lib/communities/ids'
import { createClient } from '@/lib/supabase/server'
import { isOwnClipKey } from '@/lib/posts/clip-key'
import { MAX_CONTENT_LENGTH, MAX_TITLE_LENGTH } from '@/lib/posts/constants'
import { isOwnImageKey } from '@/lib/posts/image-key'
import { deleteObject, getObjectSize } from '@/lib/storage/r2'

export type CreatePostClip = {
  /** The key createClipUpload returned, after the file was uploaded to it. */
  key: string
  /** Read from the file in the browser. Null when it couldn't be read. */
  durationSeconds: number | null
}

export type CreatePostInput = {
  communityId: string
  title: string
  content: string
  imagePath: string | null
  /** A post has an image or a clip, not both. */
  clip: CreatePostClip | null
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

  const clip = input.clip ?? null
  if (clip && input.imagePath) {
    return {
      ok: false,
      error: 'A post can have an image or a clip, not both.',
    }
  }
  if (clip && (typeof clip.key !== 'string' || !isOwnClipKey(userId, clip.key))) {
    return { ok: false, error: 'That clip could not be attached.' }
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

  // The size comes from storage, which also shows the upload finished.
  let clipSize: number | null = null
  if (clip) {
    try {
      clipSize = await getObjectSize(clip.key)
    } catch (sizeError) {
      console.error('[createPost] clip size', sizeError)
    }
    if (clipSize === null) {
      return {
        ok: false,
        error: 'Your clip could not be uploaded. Please try again.',
      }
    }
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

  if (clip && clipSize !== null) {
    const duration = clip.durationSeconds
    const { error: clipError } = await supabase.from('clips').insert({
      post_id: data.id,
      uploader_id: userId,
      storage_path: clip.key,
      size_bytes: clipSize,
      duration_seconds:
        typeof duration === 'number' && Number.isFinite(duration) && duration >= 1
          ? Math.round(duration)
          : null,
    })

    if (clipError) {
      console.error('[createPost] clip', clipError.message)
      // Don't leave the post up without its clip. The form removes the file.
      await supabase
        .from('posts')
        .delete()
        .eq('id', data.id)
        .eq('author_id', userId)
      return {
        ok: false,
        error: 'Your post could not be saved. Please try again.',
      }
    }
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

  const failed = {
    ok: false as const,
    error: 'Your post could not be deleted. Please try again.',
  }

  // The file keys are read first, because deleting the post also deletes its
  // clip row. Matches only the author's own post, as in updatePost.
  const { data: post, error: readError } = await supabase
    .from('posts')
    .select('image_path, clip:clips!clips_post_id_fkey(storage_path)')
    .eq('id', postId)
    .eq('author_id', userId)
    .maybeSingle()

  if (readError || !post) return failed

  const { data, error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', userId)
    .select('id')
    .maybeSingle()

  if (error || !data) return failed

  const fileKeys: string[] = []
  if (post.image_path && isOwnImageKey(userId, post.image_path)) {
    fileKeys.push(post.image_path)
  }
  if (post.clip && isOwnClipKey(userId, post.clip.storage_path)) {
    fileKeys.push(post.clip.storage_path)
  }

  // The post is gone either way, so a file that couldn't be removed is only
  // logged.
  for (const key of fileKeys) {
    try {
      if (!(await deleteObject(key))) {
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

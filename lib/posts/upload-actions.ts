'use server'

import { createClient } from '@/lib/supabase/server'
import { isOwnClipKey } from '@/lib/posts/clip-key'
import {
  CLIP_EXTENSIONS,
  IMAGE_EXTENSIONS,
  MAX_CLIP_BYTES,
  MAX_IMAGE_BYTES,
} from '@/lib/posts/constants'
import { isOwnImageKey } from '@/lib/posts/image-key'
import { deleteObject, signUpload } from '@/lib/storage/r2'

export type CreateImageUploadInput = {
  contentType: string
  size: number
}

export type CreateImageUploadResult =
  | { ok: true; key: string; uploadUrl: string }
  | { ok: false; error: string }

export async function createImageUpload(
  input: CreateImageUploadInput
): Promise<CreateImageUploadResult> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) {
    return { ok: false, error: 'Please log in to upload an image.' }
  }

  const extension = IMAGE_EXTENSIONS[input.contentType]
  if (!extension) {
    return { ok: false, error: 'Images must be PNG, JPEG, WebP, or GIF.' }
  }
  if (
    !Number.isInteger(input.size) ||
    input.size <= 0 ||
    input.size > MAX_IMAGE_BYTES
  ) {
    return { ok: false, error: 'Images can be up to 5 MB.' }
  }

  const key = `${userId}/${crypto.randomUUID()}.${extension}`
  try {
    const uploadUrl = await signUpload(key, input.contentType, input.size)
    return { ok: true, key, uploadUrl }
  } catch (error) {
    console.error('[createImageUpload]', error)
    return {
      ok: false,
      error: 'Your image could not be uploaded. Please try again.',
    }
  }
}

// Removes an uploaded image that never got attached to a post.
export async function discardImageUpload(key: string): Promise<void> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const userId = data.user?.id
  if (!userId || !isOwnImageKey(userId, key)) return

  try {
    if (!(await deleteObject(key))) {
      console.error('[discardImageUpload]', 'R2 delete failed')
    }
  } catch (error) {
    console.error('[discardImageUpload]', error)
  }
}

export type CreateClipUploadInput = {
  contentType: string
  size: number
}

export type CreateClipUploadResult =
  | { ok: true; key: string; uploadUrl: string }
  | { ok: false; error: string }

// The clip version of createImageUpload: the server picks the key and checks
// the type and size before signing.
export async function createClipUpload(
  input: CreateClipUploadInput
): Promise<CreateClipUploadResult> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) {
    return { ok: false, error: 'Please log in to upload a clip.' }
  }

  const extension =
    typeof input?.contentType === 'string' &&
    Object.hasOwn(CLIP_EXTENSIONS, input.contentType)
      ? CLIP_EXTENSIONS[input.contentType]
      : null
  if (!extension) {
    return { ok: false, error: 'Clips must be MP4 or WebM.' }
  }
  if (
    !Number.isInteger(input.size) ||
    input.size <= 0 ||
    input.size > MAX_CLIP_BYTES
  ) {
    return { ok: false, error: 'Clips can be up to 50 MB.' }
  }

  const key = `${userId}/${crypto.randomUUID()}.${extension}`
  try {
    const uploadUrl = await signUpload(key, input.contentType, input.size)
    return { ok: true, key, uploadUrl }
  } catch (error) {
    console.error('[createClipUpload]', error)
    return {
      ok: false,
      error: 'Your clip could not be uploaded. Please try again.',
    }
  }
}

// Removes an uploaded clip that never got attached to a post.
export async function discardClipUpload(key: string): Promise<void> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const userId = data.user?.id
  if (!userId || typeof key !== 'string' || !isOwnClipKey(userId, key)) return

  try {
    if (!(await deleteObject(key))) {
      console.error('[discardClipUpload]', 'R2 delete failed')
    }
  } catch (error) {
    console.error('[discardClipUpload]', error)
  }
}

'use server'

import { createClient } from '@/lib/supabase/server'
import { IMAGE_EXTENSIONS, MAX_IMAGE_BYTES } from '@/lib/posts/constants'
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

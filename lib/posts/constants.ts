// These match the checks on public.posts and public.clips, and in
// createImageUpload and createClipUpload.
export const MAX_TITLE_LENGTH = 200
export const MAX_CONTENT_LENGTH = 40000
export const MAX_IMAGE_BYTES = 5242880

export const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

// 50 MB, the same as the clips_size_in_range check.
export const MAX_CLIP_BYTES = 52428800

export const CLIP_EXTENSIONS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
}

// Builds the public URL for a stored file key, such as posts.image_path.
// Safe to import from both server and client code.

const MEDIA_BASE_URL = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? '').replace(
  /\/+$/,
  ''
)

export function mediaUrl(key: string): string | null {
  if (!MEDIA_BASE_URL) return null
  const path = key.split('/').map(encodeURIComponent).join('/')
  return `${MEDIA_BASE_URL}/${path}`
}

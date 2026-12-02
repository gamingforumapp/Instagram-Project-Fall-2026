import { IMAGE_EXTENSIONS } from '@/lib/posts/constants'

const EXTENSIONS = Object.values(IMAGE_EXTENSIONS).join('|')
const FILE_NAME = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(${EXTENSIONS})$`
)

// Post image keys have the form {user_id}/{uuid}.{ext}, as created by
// createImageUpload. Returns true only for a key in this user's folder.
export function isOwnImageKey(userId: string, key: string): boolean {
  const prefix = `${userId}/`
  return key.startsWith(prefix) && FILE_NAME.test(key.slice(prefix.length))
}

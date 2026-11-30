import type { Tables } from '@/lib/database.types'

export type GamerTags = Partial<
  Record<'psn' | 'xbox' | 'steam' | 'discord', string>
>

export type Profile = Pick<
  Tables<'profiles'>,
  | 'id'
  | 'username'
  | 'display_name'
  | 'bio'
  | 'avatar_url'
  | 'region'
  | 'created_at'
> & {
  gamer_tags: GamerTags
  is_own_profile: boolean
}

export interface UsernameCooldown {
  canChange: boolean
  daysRemaining: number
}

export interface UpdateProfileInput {
  username?: string
  displayName?: string
  bio?: string
  avatarUrl?: string
}

export interface FollowStats {
  followers: number
  following: number
  /** Whether the signed-in viewer follows this profile. Always false on their own profile. */
  isFollowing: boolean
}

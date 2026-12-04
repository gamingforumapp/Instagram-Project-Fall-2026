'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  MAX_COMMUNITY_DESCRIPTION_LENGTH,
  MAX_COMMUNITY_NAME_LENGTH,
  MIN_COMMUNITY_NAME_LENGTH,
} from '@/lib/communities/constants'
import { isUuid } from '@/lib/communities/ids'

export type MembershipResult = { ok: true } | { ok: false; error: string }

export type CreateCommunityInput = {
  name: string
  description: string
}

export type UpdateCommunityDescriptionInput = {
  communityId: string
  description: string
}

export type UpdateCommunityDescriptionResult =
  | { ok: true }
  | { ok: false; error: string }

export type CreateCommunityResult =
  | { ok: true; communityId: string }
  | { ok: false; error: string }

// Postgres code for "this row already exists".
const UNIQUE_VIOLATION = '23505'

async function getSignedInUserId() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  return { supabase, userId: auth?.claims.sub ?? null }
}

function refreshCommunityPages(communityId: string) {
  revalidatePath(`/communities/${communityId}`)
  revalidatePath('/communities')
}

export async function joinCommunity(
  communityId: string
): Promise<MembershipResult> {
  if (!isUuid(communityId)) {
    return { ok: false, error: 'That community could not be found.' }
  }

  const { supabase, userId } = await getSignedInUserId()
  if (!userId) {
    return { ok: false, error: 'Please log in to join a community.' }
  }

  // Users can only insert user_id and community_id, so the role is always 'member'.
  const { error } = await supabase
    .from('community_members')
    .insert({ user_id: userId, community_id: communityId })

  // Already a member (for example, joined in another tab): same end result.
  if (error && error.code !== UNIQUE_VIOLATION) {
    return {
      ok: false,
      error: 'Could not join this community. Please try again.',
    }
  }

  refreshCommunityPages(communityId)
  return { ok: true }
}

export async function leaveCommunity(
  communityId: string
): Promise<MembershipResult> {
  if (!isUuid(communityId)) {
    return { ok: false, error: 'That community could not be found.' }
  }

  const { supabase, userId } = await getSignedInUserId()
  if (!userId) {
    return { ok: false, error: 'Please log in to leave a community.' }
  }

  const { data: membership } = await supabase
    .from('community_members')
    .select('role')
    .eq('community_id', communityId)
    .eq('user_id', userId)
    .maybeSingle()

  if (membership?.role === 'owner') {
    // The database blocks this too; this gives a clear message instead of a silent no-op.
    return {
      ok: false,
      error: "Owners can't leave their own community.",
    }
  }

  const { error } = await supabase
    .from('community_members')
    .delete()
    .eq('community_id', communityId)
    .eq('user_id', userId)

  if (error) {
    return {
      ok: false,
      error: 'Could not leave this community. Please try again.',
    }
  }

  refreshCommunityPages(communityId)
  return { ok: true }
}

/**
 * Creates a community owned by the signed-in user. A database trigger adds
 * them to it as the owner, so they can post there right away.
 */
export async function createCommunity(
  input: CreateCommunityInput
): Promise<CreateCommunityResult> {
  const failed = {
    ok: false as const,
    error: 'Your community could not be created. Please try again.',
  }

  const { supabase, userId } = await getSignedInUserId()
  if (!userId) {
    return { ok: false, error: 'Please log in to create a community.' }
  }

  if (
    typeof input?.name !== 'string' ||
    typeof input?.description !== 'string'
  ) {
    return failed
  }

  const name = input.name.trim()
  const description = input.description.trim()

  if (name.length < MIN_COMMUNITY_NAME_LENGTH) {
    return {
      ok: false,
      error: `Community names need at least ${MIN_COMMUNITY_NAME_LENGTH} characters.`,
    }
  }
  if (name.length > MAX_COMMUNITY_NAME_LENGTH) {
    return {
      ok: false,
      error: `Community names can be up to ${MAX_COMMUNITY_NAME_LENGTH} characters.`,
    }
  }
  if (description.length > MAX_COMMUNITY_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Descriptions can be up to ${MAX_COMMUNITY_DESCRIPTION_LENGTH} characters.`,
    }
  }

  // The new community's id is read back, so the form can open its page.
  const { data, error } = await supabase
    .from('communities')
    .insert({ name, description: description || null, created_by: userId })
    .select('id')
    .single()

  // Names are unique ignoring case.
  if (error?.code === UNIQUE_VIOLATION) {
    return { ok: false, error: 'A community with that name already exists.' }
  }
  if (error || !data) return failed

  revalidatePath('/communities')
  return { ok: true, communityId: data.id }
}

/**
 * Changes a community's description. Only its owner can, and the name stays
 * as it is.
 */
export async function updateCommunityDescription(
  input: UpdateCommunityDescriptionInput
): Promise<UpdateCommunityDescriptionResult> {
  const failed = {
    ok: false as const,
    error: 'The description could not be saved. Please try again.',
  }

  const { supabase, userId } = await getSignedInUserId()
  if (!userId) {
    return { ok: false, error: 'Please log in to edit this community.' }
  }

  if (typeof input?.communityId !== 'string' || !isUuid(input.communityId)) {
    return { ok: false, error: 'That community could not be found.' }
  }
  if (typeof input.description !== 'string') return failed

  const description = input.description.trim()
  if (description.length > MAX_COMMUNITY_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Descriptions can be up to ${MAX_COMMUNITY_DESCRIPTION_LENGTH} characters.`,
    }
  }

  const { data: membership } = await supabase
    .from('community_members')
    .select('role')
    .eq('community_id', input.communityId)
    .eq('user_id', userId)
    .maybeSingle()

  if (membership?.role !== 'owner') {
    return { ok: false, error: 'Only the owner can edit this community.' }
  }

  // No row back means nothing was changed.
  const { data, error } = await supabase
    .from('communities')
    .update({ description: description || null })
    .eq('id', input.communityId)
    .select('id')
    .maybeSingle()

  if (error || !data) return failed

  refreshCommunityPages(input.communityId)
  return { ok: true }
}

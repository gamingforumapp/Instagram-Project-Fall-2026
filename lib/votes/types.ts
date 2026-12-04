// Shared by server and client code, so this file has no server imports.

/** A user's vote on a post: 1 is an upvote, -1 a downvote. */
export type VoteValue = 1 | -1

/** The signed-in viewer's votes, keyed by post id. Posts they haven't voted on are missing. */
export type MyVotes = Record<string, VoteValue>

export type VoteCounts = { upvoteCount: number; downvoteCount: number }

export type SetVoteResult =
  | ({ ok: true } & VoteCounts)
  | { ok: false; error: string }

# Vote on posts

**Status:** READY FOR PR
**Issue:** #4 (the voting items; the comment items are already built)
**Branch:** feature/post-voting

## Scope
Problem: Signed-in gamers can't vote on posts, so the best content can't rise to the top. The database already supports voting (`post_votes`, the vote-count trigger, and RLS), but no page or Server Action uses it. The feed shows a disabled "Like (Coming soon)" button instead.

Done when:
- A signed-in user can upvote or downvote a post from the home feed, a community feed, a profile, and the post page.
- Each user has at most one vote per post. Clicking the same arrow again removes the vote, and clicking the other arrow switches it.
- The arrow the user picked is highlighted, including after a page reload.
- Each post shows an up arrow, its vote count (upvotes minus downvotes), and a down arrow. The exact number of upvotes and downvotes shows on hover. No percentages.
- The count updates for the voter right away, and for everyone else viewing the post within a few seconds, without a page reload. Live updates for others start working once the migration has been run.
- A signed-out visitor sees the score, and clicking an arrow asks them to sign in instead of voting.
- The home feed can be sorted by "Top" (score) and "New" (newest first).
- If a vote fails, the arrow and score go back to what they were and the user sees an error.

Database change: one new migration that adds `public.posts` to the `supabase_realtime` publication, so browsers get vote-count changes. No new tables, columns, grants, or policies. Posts are already readable by everyone, so this shares nothing new. It doesn't change `lib/database.types.ts`, so the code typechecks before the migration runs. Until it runs, counts still update for the voter, but not live for others.

Out of scope:
- Showing new posts live in the feed (#50, assigned to AryKhare1987). This story only updates the counts of posts already on screen.
- Live comments. `comments` also isn't in the Realtime publication, but that belongs to the comments story.
- Voting on comments (not in the database, on purpose).
- Sharing or reposting.
- Sorting the community and profile feeds.
- Changing how many posts a feed loads, or sorting "Top" in the database (the home feed still loads the 20 newest posts and sorts those).
- Ticking the comment items on #4. They look done but the issue owner should confirm.

## What exists
- Database (done, no changes needed): `post_votes` (one row per user and post, `value` is 1 or -1), RLS so users can only see, add, change, or remove their own vote, and a trigger that keeps `posts.upvote_count` and `posts.downvote_count` in sync. `authenticated` may update only the `value` column of `post_votes`.
- Posts are shown in four places, and each one shows only `upvote_count` today:
  - Home feed: `app/page.tsx` (query) → `app/home-content.tsx` → `components/post-card.tsx` (disabled "Like (Coming soon)" button).
  - Profiles: `lib/profile/queries.ts` `getProfilePosts` → `app/profile/page.tsx` and `app/profile/[username]/page.tsx` → `app/profile/profile-content.tsx` → `PostCard`.
  - Community feed: `lib/communities/queries.ts` `getCommunityPosts` → `app/communities/[id]/page.tsx` (its own `PostItem`, shows "N upvotes" as text).
  - Post page: `lib/posts/queries.ts` `getPost` → `app/posts/[id]/page.tsx` (shows "N upvotes" as text).
- The home feed already has a client-side sort ("Latest posts" / "Most liked") over the 20 newest posts.
- Reusable: `isUuid` (`lib/communities/ids.ts`), the Server Action pattern in `lib/follows/actions.ts` and `lib/comments/actions.ts`, and the Realtime subscription pattern in `lib/hooks/usePostComments.ts`.
- Missing: any code that writes `post_votes`, reads the viewer's own votes, shows `downvote_count`, or listens for count changes.

## Plan

### 1. Migration: `supabase/migrations/<timestamp>_add_posts_to_realtime.sql`
```sql
-- Send changes to posts (such as vote counts) to browsers through Supabase Realtime.
-- posts is already readable by anon and authenticated, so this shares nothing new.
alter publication supabase_realtime add table public.posts;
```
Not run by me. A teammate runs it after merge. It doesn't change `lib/database.types.ts`. Add a line about it to the notes in `docs/database/schema.dbml`.

### 2. Server Action: `lib/votes/actions.ts` (new, `'use server'`)
`setPostVote(postId: string, value: 1 | -1 | 0): Promise<{ ok: true; upvoteCount: number; downvoteCount: number } | { ok: false; error: string }>`
- Rejects a `postId` that isn't a UUID and any `value` other than 1, -1, or 0.
- Auth: `supabase.auth.getClaims()`. No user → `{ ok: false, error: 'Sign in to vote.' }`. The user id always comes from the claims, never from the input.
- `0` → delete the viewer's row for that post.
- `1` / `-1` → update `value` on the viewer's row. If no row was updated, insert one. If the insert hits a duplicate (a double click), update again. Not an upsert, because an upsert also writes `user_id` and `post_id`, which `authenticated` isn't allowed to update.
- Then reads the post's `upvote_count` and `downvote_count` and returns them, so the voter's screen matches the database.
- Errors return a plain message. Database details are logged on the server, not sent to the browser.

### 3. Viewer's votes: `lib/votes/queries.ts` (new, `import 'server-only'`)
`getMyVotes(postIds: string[]): Promise<Record<string, 1 | -1>>`: one `select post_id, value from post_votes where post_id in (...)`. RLS returns only the viewer's own rows. Returns `{}` for a signed-out visitor, an empty list, or an error (the arrows then just aren't highlighted).

### 4. Shared types: `lib/votes/types.ts` (new, no server imports)
`type VoteValue = 1 | -1` and `type MyVotes = Record<string, VoteValue>`, so client components can import them.

### 5. Live counts: `components/votes/live-vote-counts.tsx` (new, `'use client'`)
A context provider that wraps a list of posts. It opens one Realtime channel per page (not one per post) for `UPDATE` on `public.posts` filtered by `id=in.(...)` for the posts on screen (each feed shows at most 50, under Realtime's limit of 100), and keeps a map of post id → `{ upvoteCount, downvoteCount }`. Removes the channel on unmount. Until the migration runs, no events arrive and nothing breaks.

### 6. Vote buttons: `components/votes/vote-buttons.tsx` (new, `'use client'`)
Props: `postId`, `upvoteCount`, `downvoteCount`, `myVote: VoteValue | null`, `canVote: boolean`.
- Renders ▲, the vote count (up minus down), ▼. The count's `title` and `aria-label` show "N upvotes, M downvotes". The arrows have `aria-pressed` and accessible labels.
- Clicking an arrow: the new vote is the clicked value, or 0 if it was already selected. The arrow and count change straight away (optimistic), then `setPostVote` runs in `useTransition`. On success the count is set from the result. On failure the arrow and count go back and a short error shows under the buttons. The arrows are disabled while a vote is saving.
- Counts from the live provider replace the shown counts, except while the viewer's own vote is saving.
- `canVote` false: clicking an arrow shows "Sign in to vote" with links to `/login` and `/signup`. No vote is sent.
- Imports only the Server Action, the browser client, and `lib/votes/types.ts`, never server-only code.

### 7. Queries: add `downvote_count` to the selects and types
- `components/post-card.tsx` `FeedPost`, `lib/communities/queries.ts` `CommunityPost`: add `'downvote_count'` to the `Pick`.
- Selects in `app/page.tsx`, `lib/communities/queries.ts`, `lib/profile/queries.ts`, `lib/posts/queries.ts`: add `downvote_count`. Each query otherwise stays the same.

### 8. Use it on each page
- `components/post-card.tsx`: replace `ComingSoonAction` (unused elsewhere, so remove it) with `VoteButtons`. New props: `myVote` and `canVote`.
- Home: `app/page.tsx` loads `getMyVotes` for the posts and passes `myVotes` and `canVote` (a real signed-in account: `viewerId !== null`, so the fake `?preview=` viewer can't vote). `app/home-content.tsx` wraps the list in `LiveVoteCounts` and passes the props to `PostCard`. The sort becomes "New" / "Top". Top sorts by the loaded count (up minus down), newest first on ties. It doesn't re-sort as live votes arrive, so posts don't jump around.
- Profiles: both profile pages load `getMyVotes` and pass `myVotes` and `canVote` into `profile-content.tsx`, which wraps the list in `LiveVoteCounts`.
- Community feed: `app/communities/[id]/page.tsx` loads `getMyVotes` and replaces the "N upvotes" text in `PostItem` with `VoteButtons`, inside `LiveVoteCounts`. Remove the "Voting isn't built yet" comment.
- Post page: `app/posts/[id]/page.tsx` does the same for the single post.

### 9. Docs
Tick nothing on #4 myself. Update `docs/features/43-post-page.md`'s note that Like stays "Coming soon".

## Data shapes
- `setPostVote(postId, value)` as above.
- `getMyVotes(postIds) → Record<postId, 1 | -1>`.
- `FeedPost = Pick<Tables<'posts'>, 'id' | 'title' | 'content' | 'created_at' | 'upvote_count' | 'downvote_count'> & { imageUrl; commentCount }`.
- Realtime payload: `payload.new` as `Pick<Tables<'posts'>, 'id' | 'upvote_count' | 'downvote_count'>`.

## Auth
- Writing a vote: `setPostVote` checks `getClaims()` and uses `claims.sub` as `user_id`. RLS also requires `user_id = auth.uid()` on insert, update, and delete.
- Reading own votes: RLS only returns the viewer's rows. Signed-out visitors get none.
- Counts and live updates: public, the same as posts are today.

## Database changes
One migration (step 1). No new tables, columns, grants, or policies.

## New dependencies
None.

## Verification
Checked on Dec 3, 2026, against the shared Supabase database, signed in as an existing account in the browser pane. Every test vote was removed afterwards, and all posts on the home feed are back to 0 up and 0 down.

- `npm run lint`, `npx tsc --noEmit`, `npm run build`: all pass.
- Home feed (signed in): upvote → ▲ highlighted, count 1, hover "1 upvote, 0 downvotes". Reload → still highlighted. ▼ → switches to -1. ▼ again → vote removed, back to 0.
- Home sort: the options are "New" and "Top". With one post upvoted, Top put it first after a reload. New stays newest first.
- Post page: downvote → -1 in blue. Reload → still highlighted.
- Community feed: the same post showed the downvote from the post page. Clicking ▼ removed it.
- Profile (`/profile`): upvote and remove both work.
- Failure: with the dev server stopped, a vote reverted and showed "Your vote could not be saved. Check your connection and try again." (This found a bug: the request failing threw instead of returning an error. Fixed with a `try`/`catch` in `vote-buttons.tsx`.)
- Signed out (pages fetched without cookies): home, a community, and a post page return 200 and render the arrows and counts.
- No errors in the browser console or the server log, apart from the ones caused on purpose by the failure test.

Not checked:
- Clicking an arrow while signed out (the "Sign in to vote" prompt). The browser pane was signed in to a real account, and I didn't sign it out.
- Live counts for other users. That needs the migration to be run first. Then open the same post in two browsers signed in as different accounts and vote in one.
- The Server Action rejecting a signed-out request. The code returns "Sign in to vote." when there is no user, but I didn't send a request without a session.

## Notes
- The sign-in prompt links to `/login` and `/signup` without a return path.

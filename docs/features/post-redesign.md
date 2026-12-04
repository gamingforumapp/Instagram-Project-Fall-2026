# Post redesign

**Status:** READY FOR PR
**Issue:** none (no issue will be created for this story)
**Branch:** feature/post-redesign, rebased onto main after voting (#53) merged

## Scope
Problem: Posts look different on every page. The home feed and profiles use `PostCard`, the community page has its own `PostItem`, and the post page has its own layout. All of them are plain, and the vote arrows sit in the bottom row.

Done when:
- One shared post card is used on the home feed, community feeds, and profiles. The community page's `PostItem` is removed.
- The card has the vote column on the left. Above the title: the community chip, the author's avatar and name, and the date.
- Body text is clipped to 3 lines in feeds. Images show at a fixed aspect ratio, so the feed doesn't jump as they load.
- The home feed has a Card / Compact toggle. The choice lasts until the page is left (not saved).
- The post page has a bigger vote column, the full text, and a full-size image.
- The comment thread has avatars, an "OP" tag on the post author's comments, and "Show replies" to fold a thread.
- Signed-out visitors see the same layout. Missing avatars fall back to initials.

Out of scope:
- The ⋯ menu. Editing and deleting posts came in #52 (see Notes).
- Editing comments and the "edited" label (the story after that).
- Share, comment votes, and the spoiler/NSFW blur (#10).
- Relative times ("2h ago"). Dates stay in the fixed format, so the server and browser render the same text.
- Saving the Card / Compact choice between visits.

Database changes: none. Avatars only need `avatar_url` added to the feed queries.

## What exists
- `components/post-card.tsx`: `PostCard` and the `FeedPost` type. Used by the home feed (`app/home-content.tsx`) and profiles (`app/profile/profile-content.tsx`). It has `VoteButtons` in the bottom row, and an `action` slot the home feed uses for "View profile".
- `app/communities/[id]/page.tsx`: its own `PostItem`, a near copy of `PostCard`.
- `app/posts/[id]/page.tsx`: its own layout for the full post.
- The three feed queries each map rows by hand: `app/page.tsx`, `lib/communities/queries.ts` `getCommunityPosts`, `lib/profile/queries.ts` `getProfilePosts`. Home and community load the author's `username` only. Profile loads the community's `name` only. `lib/posts/queries.ts` imports `FeedPost` from a component file.
- `components/votes/vote-buttons.tsx`: one horizontal layout.
- `components/comments/post-comments.tsx`: comments already show avatars (with an initial as fallback), nested replies, Reply, and Delete. No OP tag, no way to fold replies.
- `profiles.avatar_url` is a full URL (OAuth picture or the public URL of an uploaded avatar), shown with `<img>`.

## Plan

### 1. Shared feed data: `lib/posts/feed.ts` (new, no server imports)
- `FEED_POST_SELECT`: one select string for feeds: `id, title, content, created_at, upvote_count, downvote_count, image_path, author:profiles!posts_author_id_fkey(username, display_name, avatar_url), community:communities!posts_community_id_fkey(id, name), comments!comments_post_id_fkey(count)`. Both foreign keys are named, since posts reaches profiles and communities in more than one way.
- `FeedPost` type (moved here from `post-card.tsx`): the post columns plus `author`, `community`, `imageUrl`, and `commentCount`.
- `toFeedPost(row)`: maps a row to `FeedPost` (image URL through `mediaUrl()`, comment count).
- The three feed queries use these. Each keeps its own filters, order, and limit (including `.is('comments.deleted_at', null)` and the spoiler/NSFW filters). `HomePost`, `CommunityPost`, and `ProfilePost` become `FeedPost`.

### 2. Avatar: `components/avatar.tsx` (new)
`Avatar({ url, name, size })`: the image if there is one, otherwise the first letter of the name in a circle. `alt=""`, because the name is always shown next to it. Used by the post card, the post page, and comments.

### 3. Byline: `components/posts/post-byline.tsx` (new)
The line above the title: community chip (links to the community), avatar, author name, and date. Props choose whether to show the community and the author, and whether the author name links to their profile (signed-in only, as today). A deleted author shows "[deleted]".

### 4. Vote buttons: `components/votes/vote-buttons.tsx`
Add `orientation: 'row' | 'column'` (default `'row'`) and `size: 'md' | 'lg'`. Behavior doesn't change.

### 5. Post card: `components/post-card.tsx`
- `variant: 'card' | 'compact'`.
- Card: vote column on the left (`VoteButtons` in a column), then byline, title, body clipped to 3 lines (`line-clamp-3`), image in a fixed 16:9 box (`aspect-video`, `object-cover`), and the comment count.
- Compact: one row: vote column, a 64×48 thumbnail (the image, or a text icon), title, and one meta line (community · author · date · N comments).
- Props: `showCommunity`, `showAuthor`, `canViewProfiles`, `myVote`, `canVote`. The `action` slot is removed.

### 6. Home: `app/page.tsx`, `app/home-content.tsx`
- Use `FEED_POST_SELECT` and `toFeedPost`.
- Add a Card / Compact switch next to the New / Top sort (`useState`, not saved).
- The "View profile" link and its locked button on each post go away. The author's name in the byline links to their profile for signed-in users. Signed-out visitors see the name as text, the same as on the post page today.

### 7. Community feed: `lib/communities/queries.ts`, `app/communities/[id]/page.tsx`
Use the shared select. Replace `PostItem` with `PostCard` (`showCommunity={false}`, since the page is already that community) and delete `PostItem`.

### 8. Profiles: `lib/profile/queries.ts`, `app/profile/profile-content.tsx`
Use the shared select. `PostCard` with `showAuthor={false}` (the page is already that person). The "in {community}" text becomes the community chip.

### 9. Post page: `lib/posts/queries.ts`, `app/posts/[id]/page.tsx`
- `getPost` also loads `author_id` and the author's `avatar_url`. `PostDetail` stops importing from a component file.
- Layout: a card with a large vote column (`size="lg"`, column), byline, large title, full text, the full image at its own size, and the comment count.
- Passes `postAuthorId` to `PostComments`.

### 10. Comments: `components/comments/post-comments.tsx`
- Use `Avatar`.
- "OP" tag next to the name when `comment.author_id === postAuthorId` and the comment isn't deleted.
- Comments with replies get "Hide N replies" / "Show N replies" (N counts all replies below it). Threads start open.
- Restyle to match the new cards (same borders, spacing, and colors). Reply, Delete, and posting work the same.

## Data shapes
- `FeedPost = Pick<Tables<'posts'>, 'id' | 'title' | 'content' | 'created_at' | 'upvote_count' | 'downvote_count'> & { author: Pick<Tables<'profiles'>, 'username' | 'display_name' | 'avatar_url'> | null; community: Pick<Tables<'communities'>, 'id' | 'name'> | null; imageUrl: string | null; commentCount: number }`
- `PostDetail = Omit<FeedPost, 'commentCount'> & { author_id: string | null }`
- `PostComments` gains `postAuthorId?: string | null`.

## Auth
No new reads or writes. Profile links stay signed-in only, as today. Voting is unchanged.

## Database changes
None.

## New dependencies
None.

## Verification
Checked on Dec 3, 2026, against the shared Supabase database, signed in as an existing account in the browser pane.

- `npm run lint`, `npx tsc --noEmit`, `npm run build`: all pass.
- The shared feed query runs without errors on the home feed (11 posts), a community (2), a profile (8), and the post page. Authors, avatars, communities, images, and comment counts all load.
- Home, card view: vote column, byline (community, avatar, name, date), title, 3-line clip, 16:9 image. Checked at 339px and 1280px wide. At 339px the byline wrapped with a stray "·" before the date, so the dot was removed.
- Home, compact view: one row per post with a thumbnail or text icon. Rows were 98px tall with the normal arrows, so a small arrow size was added (now 78px).
- Community page: uses `PostCard`, no community chip, author links to the profile. Upvote and remove still work in the vote column.
- Profile (`/profile`): no author shown, community chip shown.
- Post page: large vote column, byline, full text. Comments: "Hide 3 replies" hides the thread (5 names shown → 2) and "Show 3 replies" brings it back.
- Signed out (pages fetched without cookies): home, a community, a post, and `/profile/tester` return 200, render the posts and arrows, and have no profile links.
- No hydration warnings. No new console or server errors.

Not checked:
- The OP tag. No comment in the database is by its own post's author, and a test comment can't be fully removed (deleting leaves "[deleted]"). To check: comment on your own post.
- Clicking an arrow while signed out (the browser pane is signed in to a real account).
- Compact view on a phone-width screen (checked at 1280px only).

Rechecked on Dec 4, 2026, after rebasing onto main (with #52 edit/delete and #53 voting), in the browser pane against the shared Supabase database:

- `npm run lint`, `npx tsc --noEmit`, `npm run build`: all pass.
- Home, card and compact view at 1280px and 360px. At 360px, compact rows were 473px wide in a 320px column, so titles ran off the right edge. On narrow screens the feed grid had no column template, so its column grew to fit the longest one-line title. Fixed with `grid-cols-1` in `app/home-content.tsx`. Rows are now 320px and titles end in "…".
- Community page, `/profile`, and `/profile/tester` use the same card as the home feed (community chip hidden on the community page, author hidden on profiles).
- Post page: vote column on the left, byline above the title.
- Edit and Delete from #52 are at the bottom of the redesigned post card. They show on the signed-in user's own post, not on someone else's post, and not when signed out. Edit opens `/posts/{id}/edit` with the title filled in. Delete shows "Delete this post and its comments? This can't be undone." with Cancel focused. Cancel was clicked; no post was deleted.
- OP tag: the signed-in user commented on their own post, and the comment shows "OP". Comments by other people on someone else's post show no tag.
- Hide/Show replies: "Hide 3 replies" folds the thread and "Show 3 replies" brings it back. The count includes a "[deleted]" reply that is still shown in the thread.
- Signed out: home, a community, a profile, and a post render with vote arrows, no Edit/Delete, and no profile links. Clicking an arrow on the community page, the home feed (card and compact), and the post page shows "Sign in or create an account to vote." Post title and comment-count links work.
- No console errors from the app, and no errors in the dev server log.

Not checked:
- Confirming a delete (the post would be gone for good).
- Live vote counts updating across two browsers. That needs migration `20261203214244_add_posts_to_realtime.sql` (from #53) to have been run on Supabase.
- A post whose image loads in the feed at 360px. The one image post that fails, "[TEST] 6 with image" (Nov 2), has no file in R2. That is old test data, not this branch. Its empty box still keeps the 16:9 shape.

## Notes
- Edit and Delete (#52) now sit at the bottom of the redesigned post card on the post page, through `PostOwnerActions`. Their behavior is unchanged.
- The first PR for this branch (#54) was stacked on `feature/vote-on-posts` and was merged into that branch after #53 had already merged, so the redesign never reached main. The PR into main replaces it.

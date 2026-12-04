# Add the clips table

**Status:** READY FOR PR
**Issue:** none yet (create one before the PR)
**Branch:** feature/clips-table

## Scope
Problem: Gamers can't share video clips. A post can only hold one image (`posts.image_path`), and the database has nowhere to record a video. Video upload (PR 2) needs a `clips` table before it can be built and tested against a real database.

This is PR 1 of 2:
1. **This story:** the `clips` migration.
2. **Next story:** video upload and playback (`createClipUpload`, the create-post form, the post card and post page). It starts after this migration has been run and the types regenerated.

Done when:
- A new migration `supabase/migrations/<timestamp>_create_clips.sql` creates `public.clips` following the draft in `docs/database/schema.dbml`: each clip belongs to one post, and the post provides comments, votes, feeds and search.
- In the same migration: RLS is enabled, each role gets only the grants it needs, and there is one policy per operation, following the `posts` pattern.
- `docs/database/schema.dbml` moves `clips` out of "soon_features" and says clip files are stored in R2, not a Supabase bucket.
- The PR says the migration has not been run yet. After merging, a teammate runs it in the Supabase SQL Editor, runs `npm run db:types`, and commits `lib/database.types.ts`.

Out of scope:
- Uploading, the create-post form, and playback (next story).
- A Supabase Storage `clips` bucket. Clip files go in R2, like post images (see `docs/features/media-storage-r2.md`).
- Making thumbnails, transcoding, and adaptive streaming (Mux or Cloudflare Stream, if ever).
- A clips feed or page, choosing a game for a clip, and clip view counts.
- `game_reviews`, which stays in "soon_features".

## What exists
- Draft design: `docs/database/schema.dbml:309` (`clips`: `id`, `post_id` unique, `uploader_id`, `game_id`, `storage_path`, `thumbnail_path`, `size_bytes`, `duration_seconds`, `created_at`, plus indexes and delete rules).
- Patterns: `public.posts` in `supabase/migrations/20261016183754_init_schema.sql` (revoke all, column grants, one policy per operation) and the membership rule in `20261101193020_require_membership_to_post.sql`.
- R2 key format for post images: `{user_id}/{uuid}.{ext}`, checked by `lib/posts/image-key.ts`.
- No `clips` table in `lib/database.types.ts`. No open issue, branch, or PR for clips or video.

## Plan
Decisions for approval:
1. Max clip size: 50 MB, enforced by a check constraint and, in PR 2, the upload action. **Confirmed (2026-12-04).** The free R2 plan's 10 GB holds about 200 clips at 50 MB; the local bucket used 0.12 MB when checked. A later migration can change the limit.
2. Users get only `select` and `insert` on clips, and only on the columns PR 2 writes. **Approved (2026-12-04).**
3. Verify the migration on a local Supabase (needs Docker running and a one-time CLI download through `npx`). **Approved (2026-12-04).**

Steps:
1. Create the branch `feature/clips-table` from an up-to-date `main`, and move this doc onto it.
2. Add `supabase/migrations/<YYYYMMDDHHMMSS>_create_clips.sql` (details below).
3. Update `docs/database/schema.dbml`:
   - Move `clips` out of the "soon_features" group, and update the group note and the project note that call clips "soon".
   - Change the `storage_path` note from "clips bucket" to the R2 key `{uploader_id}/{uuid}.mp4` or `.webm`.
   - Change the `size_bytes` note: the limit is checked by the upload action, the signed upload link, and the new check constraint.
   - Add the new check constraints to the notes.
4. Don't touch `lib/database.types.ts`. It's regenerated after the migration runs.
5. No app code changes in this PR.

### The migration
Follows the `posts` section of `20261016183754_init_schema.sql`: table, indexes, RLS, `revoke all`, grants, then policies.

```sql
create table public.clips (
  id               uuid primary key default gen_random_uuid(),
  post_id          uuid not null unique references public.posts (id) on delete cascade,
  uploader_id      uuid references public.profiles (id) on delete set null,
  game_id          uuid references public.games (id) on delete set null,
  storage_path     text not null unique,
  thumbnail_path   text,
  size_bytes       bigint not null,
  duration_seconds integer,
  created_at       timestamptz not null default now(),
  constraint clips_size_in_range check (size_bytes > 0 and size_bytes <= 52428800),  -- 50 MB, decision 1
  constraint clips_duration_positive check (duration_seconds is null or duration_seconds > 0),
  constraint clips_storage_path_format check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp4|webm)$')
);

create index clips_game_feed_idx on public.clips (game_id, created_at);
create index clips_uploader_idx on public.clips (uploader_id, created_at);
-- post_id already has an index from its unique constraint.
```

Comments on `uploader_id` (NULL after the uploader deletes their account and keeps their posts) and `post_id` (each clip is shared through one post).

Grants (decision 2):
- `anon`, `authenticated`: `select`. Clips are as public as the posts they belong to.
- `authenticated`: `insert (post_id, uploader_id, storage_path, size_bytes, duration_seconds)`. These are the only columns PR 2 writes. `game_id` and `thumbnail_path` get grants in the stories that use them. `id` and `created_at` are set by the database.
- No `update` or `delete` for users. A clip is removed when its post is deleted (`on delete cascade`). Changing the video on an existing post is out of scope.
- `service_role`: `select, insert, update, delete`, as on `posts` (the account deletion endpoint, for example).

Policies, one per operation:
- **select** "Anyone can view clips", `to anon, authenticated`, `using (true)`. Same rule as "Anyone can view posts": every post is public, so its clip is too.
- **insert** "Users can add a clip to their own post", `to authenticated`, `with check`:
  - `uploader_id = (select auth.uid())`
  - `split_part(storage_path, '/', 1) = (select auth.uid())::text` (the file is in the uploader's own R2 folder, the same rule `lib/posts/image-key.ts` applies to images)
  - `exists (select 1 from public.posts as p where p.id = clips.post_id and p.author_id = (select auth.uid()))`
- No update or delete policies, because there are no user grants for them.

No triggers, and no Realtime publication change.

### Data shapes
After the types are regenerated, PR 2 uses `Tables<'clips'>` and `TablesInsert<'clips'>`. A feed query will embed `clips!clips_post_id_fkey(storage_path, duration_seconds)` from `posts`, naming the foreign key as AGENTS.md asks.

### Auth
Enforced by the grants and policies above. The PR 2 Server Action still checks the user with `getClaims()` and checks the key format before inserting, as `createPost` does for images.

### Database changes
The migration above, and nothing else. It is not run by this PR. After merging, a teammate runs it in the Supabase SQL Editor, runs `npm run db:types`, and commits `lib/database.types.ts`.

### New dependencies
None.

### Notes for PR 2 (not this PR)
- Creating the post and its clip is two inserts. If the clip insert fails, PR 2 deletes the new post (or uses a database function, decided then).
- `deletePost` must read the clip's `storage_path` before deleting the post, so the R2 file can be removed.
- A post has an image or a clip, not both. The form enforces this; the database doesn't.
- iPhone `.mov` files are not accepted. Browsers other than Safari can't always play them.

## Verification
Checked on 2026-12-04:
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass. This PR has no app code, so they only confirm nothing else broke.
- All five migrations, including the new one, applied cleanly to a fresh local Supabase (Supabase CLI 3.5.0, run with `npx` in a throwaway folder, not added to the repo).
- Access rules, tested with SQL as signed-out (`anon`) and as two signed-in users, A and B:

| # | Case | Expected | Result |
|---|---|---|---|
| 1 | A adds a clip to A's post, key in A's folder | allowed | allowed |
| 2 | A adds a clip to B's post | refused | refused (RLS) |
| 3 | A uses a key in B's folder | refused | refused (RLS) |
| 4 | A sets B as the uploader | refused | refused (RLS) |
| 5 | A second clip on the same post | refused | refused (unique `post_id`) |
| 6 | Size 52428801 bytes (over 50 MB) | refused | refused (`clips_size_in_range`) |
| 6b | Size exactly 50 MB, `.webm` key | allowed | allowed |
| 7 | `.mov` key | refused | refused (`clips_storage_path_format`) |
| 8 | Duration 0 | refused | refused (`clips_duration_positive`) |
| 9 | A writes `game_id` | refused | refused (no column grant) |
| 10 | Signed-out insert | refused | refused (no grant) |
| 11 | A updates A's clip | refused | refused (no grant) |
| 12 | A deletes A's clip directly | refused | refused (no grant) |
| 13 | Signed-out read | sees the clip | sees it |
| 14 | B reads A's clip | sees the clip | sees it |
| 15 | A deletes the post | clip deleted | deleted (cascade) |
| 16 | A's account is deleted, post kept | `uploader_id` set to NULL | NULL |

Not checked:
- The migration has not been run on the team's Supabase project. A teammate runs it after merging.
- `lib/database.types.ts` isn't regenerated, so no app code uses `clips` yet. Generating types from the local database printed nothing, and it wasn't retried.
- No app pages change, so there was nothing to check in the browser.

## Notes for PR 2 (not this PR)
- Creating the post and its clip is two inserts. If the clip insert fails, PR 2 deletes the new post (or uses a database function, decided then).
- `deletePost` must read the clip's `storage_path` before deleting the post, so the R2 file can be removed.
- A post has an image or a clip, not both. The form enforces this; the database doesn't.
- iPhone `.mov` files are not accepted. Browsers other than Safari can't always play them.

## Verification
- `npm run lint`, `npx tsc --noEmit`, `npm run build` (no app code changes, so these only confirm nothing broke).
- Decision 3: run every migration, including the new one, on a local Supabase (`npx supabase start`, which needs Docker running and downloads the Supabase CLI). Then test as `anon` and as two signed-in users:
  - Anyone can select clips.
  - A user can insert a clip for their own post with a key in their own folder.
  - Inserts are refused for someone else's post, a key in another user's folder, a second clip on the same post, a size over 50 MB, a bad key format, and from `anon`.
  - Deleting the post deletes its clip.
  - Without local Supabase, the SQL is only checked by reading it, and the PR says so.

## Notes
- Video upload was first considered as a frontend-only change. A post needs a database field pointing at its video, so a migration is required. Reusing `posts.image_path` for videos was rejected: it goes against the `clips` design in `schema.dbml`, and it would need a data migration later.

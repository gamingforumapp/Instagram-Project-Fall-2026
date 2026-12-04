# Upload a clip with a post

**Status:** READY FOR PR
**Issue:** none
**Branch:** feature/clip-upload

This is the second of the two video PRs. The first (#60, `docs/features/clips-table.md`) added the `clips` table. Its migration has been run on Supabase, and this PR regenerates `lib/database.types.ts`.

## Scope
Problem: A post can hold text and an image, but not a video, so gamers can't share clips.

Done when:
- The create post form has a **Clip** tab next to Text and Images. It takes one MP4 or WebM file, up to 50 MB.
- A post has an image or a clip, not both. Picking one removes the other.
- Posting with a clip opens the new post, and the clip plays there with the browser's video controls.
- The clip also plays in the card view of the home, community, and profile feeds. It doesn't start by itself. The compact view shows a play icon in place of the thumbnail.
- A file that is too big or the wrong type is refused in the form with a clear message.
- If the post or its clip can't be saved, nothing is left behind: no post, no clip row, and no file.
- Deleting a post also removes its clip file from R2.
- The edit post page shows the clip, with the note that it can't be changed there.

Out of scope:
- Thumbnails (`clips.thumbnail_path`) and tagging a clip with a game (`clips.game_id`).
- An upload progress bar. The button shows "Posting..." while the file uploads.
- Converting or compressing video. iPhone `.mov` files are not accepted (see the notes in `clips-table.md`).
- A separate clips page or feed.
- Changing or removing a clip after posting.

## What exists
- `public.clips` with RLS: anyone can read, and a signed-in user can add one clip to their own post with a file in their own folder (`{user_id}/{uuid}.mp4` or `.webm`, up to 50 MB).
- `lib/storage/r2.ts`: `signUpload(key, contentType, size)` and `deleteObject(key)`.
- `lib/posts/upload-actions.ts`: `createImageUpload` and `discardImageUpload`, the pattern to copy.
- `lib/posts/actions.ts`: `createPost` (returns the new post's id) and `deletePost` (removes the image file).
- `lib/posts/feed.ts`: `FEED_POST_SELECT`, `FeedPost`, and `toFeedPost`, used by every feed.
- `app/posts/new/create-post-form.tsx`: the Text and Images tabs.

## Plan
1. **`lib/database.types.ts`:** regenerated with `npm run db:types`, so `clips` is typed.
2. **`lib/posts/constants.ts`:** `MAX_CLIP_BYTES` (50 MB) and `CLIP_EXTENSIONS` (`video/mp4`, `video/webm`), matching the checks on `public.clips`.
3. **`lib/posts/clip-key.ts`** (new): `isOwnClipKey(userId, key)`, the clip version of `isOwnImageKey`.
4. **`lib/posts/upload-actions.ts`:** `createClipUpload({ contentType, size })` and `discardClipUpload(key)`. Same checks and short-lived upload link as images.
5. **`lib/posts/actions.ts`:**
   - `createPost` takes an optional clip (`key`, `size`, `durationSeconds`). It refuses an image and a clip together. After the post is inserted, it inserts the clip row. If that fails, it deletes the new post and returns an error.
   - `deletePost` reads the post's image and clip keys first, deletes the post, then removes both files from R2.
6. **`lib/posts/feed.ts`** and **`lib/posts/queries.ts`:** the selects also load the post's clip (`clips!clips_post_id_fkey(storage_path)`), and `FeedPost` gets `clipUrl`.
7. **`components/post-card.tsx`:** a `<video controls preload="metadata">` in the card view, and a play icon in the compact view.
8. **`app/posts/[id]/page.tsx`:** the video player on the post page.
9. **`app/posts/new/create-post-form.tsx`:** the Clip tab. Checks the type and size, reads the duration in the browser, uploads to R2, and passes the clip to `createPost`. A failed post discards the uploaded file.
10. **`app/posts/[id]/edit/`:** shows the clip with the "can't be changed here" note.

Data shapes:
- `createClipUpload(input: { contentType: string; size: number }): Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }>`
- `createPost` input adds `clip: { key: string; durationSeconds: number | null } | null`
- `FeedPost` adds `clipUrl: string | null`

Auth:
- Only signed-in users get an upload link, and only for a key in their own folder. `createPost` checks the user and the key again.
- The database policy only accepts a clip added by the post's author, as themselves, with a file in their own folder.
- Signed-out visitors can watch clips, the same as they can see images.

Database changes: none in this PR. The `clips` migration from #60 has been run.

New dependencies: none.

## Verification
Checked on Dec 4, 2026:
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass.
- Signed out, in `npm run dev` against the live database: the home feed, a community, a profile, and a post page all load with the clip added to their queries, with no server errors.
- Signed in (Dominic): posted two MP4 clips from the Clip tab. Each opened its post, and the clip showed on the post page, the home feed, and the profile.
- Deleted both posts. Afterwards the database had no clip rows, the R2 bucket had no files from that account's clips, and the server logged no storage errors.

Not checked:
- A WebM clip.
- The refusals for a file over 50 MB and for a `.mov` file.
- Playing a clip while signed out.
- A post that fails to save after its clip has uploaded.

## Notes
- The first PR's doc said its author would build this PR, so the team should know this one is taken.
- Changes from the plan while building:
  - `createPost` doesn't take the clip's size from the browser. It reads the size of the uploaded file from R2 (`getObjectSize` in `lib/storage/r2.ts`), which also confirms the upload finished before the post is saved.

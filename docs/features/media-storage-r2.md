# Move post image storage to Cloudflare R2

**Status:** READY FOR PR
**Issue:** none yet (create one before the PR)
**Branch:** feature/media-storage-r2

## Scope
Problem: Supabase's free plan includes 1 GB of file storage and 5 GB of uncached egress a month. Post images (and clips later) will reach those limits early.

Done when:
- New post images upload to a Cloudflare R2 bucket, not Supabase Storage.
- Every page that shows a post image loads it from R2.
- If saving the post fails, the uploaded file is removed, the same way it is today.
- Supabase stays in place for the database and auth.

Out of scope:
- Video clips. `clips` is still a "soon" table with no story. This change makes clips cheaper to add later (see Notes).
- Avatars. The `avatars` bucket exists, but nothing uploads to it yet.
- Image resizing or format conversion.
- Deleting the Supabase `post-images` bucket. Do that in a later cleanup PR, after R2 has been running for a while.

## What exists
- Upload: `app/posts/new/create-post-form.tsx` (client) uploads straight to the `post-images` bucket as `{user_id}/{uuid}.{ext}` and removes the file if `createPost` fails.
- Save: `lib/posts/actions.ts` `createPost` stores the key in `posts.image_path` and checks that it starts with the user's id.
- Limits: `lib/posts/constants.ts` (5 MB; PNG, JPEG, WebP, GIF), matching the bucket settings in `20261016183754_init_schema.sql`.
- Display: the URL is built from `image_path` at read time with `getPublicUrl` in `app/page.tsx`, `lib/communities/queries.ts`, and `lib/profile/queries.ts`, and `lib/posts/queries.ts` (added by PR #44).
- Rendering uses plain `<img>`, so `next.config.ts` needs no image host.

Because only the key is stored, the database doesn't change. Switching providers means changing the upload and one URL helper.

## Options compared (checked Nov 2026)

| | Free storage | Egress | Fits images | Fits clips | Setup |
|---|---|---|---|---|---|
| Supabase Storage (today) | 1 GB | 5 GB/mo uncached | yes | barely | done |
| **Cloudflare R2** | **10 GB/mo**, 1M writes, 10M reads | **free, always** | yes | yes (MP4 files) | S3 API, presigned uploads |
| AWS S3 | $100-200 in credits for 6 months, new accounts only | about $0.09/GB after the free allowance | yes | yes | S3 API, IAM setup |
| Mux | 10 videos total | 100k minutes/mo | no | only 10 videos | SDK, webhooks |
| Cloudflare Stream | no free plan | paid per minute | no | yes | API |

Decision (Dec 2026): **Cloudflare R2.** It has the largest free storage that doesn't expire, egress is never billed (a feed of images and clips is mostly reads), and it uses the S3 API, so the code would work with S3 later with only config changes. Mux and Stream are video services (transcoding, adaptive streaming). Consider them when clips need that, not for storage.

## Plan
1. **Cloudflare setup (done by a team member, not an agent):** create the bucket, an API token scoped to that bucket only, a public URL (a custom domain; `r2.dev` URLs are rate-limited and meant for development), and a CORS rule that allows `PUT` from `http://localhost:3000` and the Vercel domains.
2. **Env vars:** add `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and `NEXT_PUBLIC_MEDIA_BASE_URL` to `.env.example` (placeholders), `.env.local`, and Vercel.
3. **`lib/storage/r2.ts`** (new, starts with `import 'server-only'`): creates the S3 client for R2, plus `signImageUpload(key, contentType, size)` and `deleteObject(key)`.
4. **`lib/storage/media-url.ts`** (new, no server imports): `mediaUrl(key: string): string`, which joins `NEXT_PUBLIC_MEDIA_BASE_URL` and the key.
5. **`lib/posts/upload-actions.ts`** (new Server Actions):
   - `createImageUpload({ contentType, size })` checks the user with `getClaims()`, checks type and size against `lib/posts/constants.ts`, builds the key `{user_id}/{uuid}.{ext}` on the server, and returns `{ ok: true, key, uploadUrl }` with a short expiry. The signature covers the content type and size.
   - `discardImageUpload(key)` checks the user and that the key is in their folder, then deletes it.
6. **`app/posts/new/create-post-form.tsx`:** replace the Supabase upload with `createImageUpload` and then a `fetch(uploadUrl, { method: 'PUT' })`. Replace `.remove()` with `discardImageUpload`. Error messages stay the same.
7. **Read paths:** replace the four `getPublicUrl` calls with `mediaUrl(image_path)`.
8. **Existing files:** not copied (decided Dec 2026). Posts created before this change keep their `image_path`, but the image no longer loads. If needed later, copy the files from `post-images` to R2 with the same keys, and they show again with no code change.
9. **Docs:** update the `posts.image_path` note in `docs/database/schema.dbml` to say R2. No migration, so no `db:types` run.

Data shapes:
- `createImageUpload(input: { contentType: string; size: number }): Promise<{ ok: true; key: string; uploadUrl: string } | { ok: false; error: string }>`
- `discardImageUpload(key: string): Promise<{ ok: boolean }>`
- `createPost` stays the same (`imagePath: string | null`).

Auth: signed-out visitors can still view images (public URL). Only signed-in users can get an upload URL, and only for a key in their own folder. Both Server Actions check the user themselves, and `createPost` keeps its existing check.

Database changes: none.

## New dependencies
- `aws4fetch` 1.0.20 (approved Dec 2026): a small request signer with no dependencies, shown in Cloudflare's R2 docs. Chosen over the AWS SDK because the app only needs two operations (upload link, delete).

## Verification
Checked on Dec 2, 2026, against the real R2 bucket:
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass.
- Direct R2 check: CORS preflight is allowed from `localhost:3000` and the production URL, and refused from other origins. An upload link refuses a different size or content type. A matching upload works, the public `r2.dev` URL serves it, and a delete removes it (404 afterwards).
- In `npm run dev`, signed in: a post with a PNG image published. The image loads from R2 on the home, community, profile, and single post pages.
- Failure paths: a 6 MB file and a `.txt` file are rejected in the form with the right messages. A post whose save failed (not a member of the community) showed "Join this community before posting in it.", and its uploaded file was deleted from R2.
- Signed out: `/posts/new` redirects to `/login`, and the home page still shows R2 image URLs.

Not checked yet:
- JPEG, WebP, and GIF uploads (same code path as PNG).
- The Vercel deployment (needs the env vars set in Vercel and a redeploy).

## Notes
- Changes from the plan while building:
  - Added `lib/posts/image-key.ts` (`isOwnImageKey`), used by `createPost` and `discardImageUpload`, so both accept only keys in the exact `{user_id}/{uuid}.{ext}` form that `createImageUpload` creates.
  - `CreatePostForm` no longer needs the `userId` prop, because the server now creates the key.
  - `mediaUrl()` returns `null` when `NEXT_PUBLIC_MEDIA_BASE_URL` is not set, so a post shows without its image instead of a broken link.
- Nothing deletes posts in the app yet. A future delete-post action, and deleting a community (which removes its posts), should also delete each post's image with `deleteObject()`.
- The CORS rule should allow both `http://localhost:3000` and `http://127.0.0.1:3000` (Playwright uses the second).
- Clip upload is a separate story and PR (it needs a `clips` migration). It reuses `lib/storage/r2.ts`.
- Clips later: R2 can store and serve MP4s directly (`<video src>` supports range requests), and 10 GB holds many short clips. If clips later need transcoding, thumbnails, or adaptive streaming, add Mux or Cloudflare Stream for video then.
- Supabase's 5 GB egress limit also matters. Moving images off Supabase means their downloads no longer count toward it.

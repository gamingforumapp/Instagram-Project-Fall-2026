# Edit and delete your own post

**Status:** READY FOR PR
**Issue:** #3 (the "User can edit or delete their own posts" item)
**Branch:** feature/edit-delete-post

## Scope
Problem: A gamer who posts something can't fix a typo in it or take it down. Authors can already delete their own comments, but a post stays as it was published.

Done when:
- The author of a post sees "Edit" and "Delete" on that post's page. Nobody else sees them.
- Edit opens a page with the post's title and body text filled in. Saving shows the changed post on the post page and in the feeds.
- Editing keeps the same limits as creating: a title is required (up to 200 characters), and body text is optional (up to 40,000 characters).
- Delete asks the author to confirm first, and says that the comments go too. After deleting, the author lands on the post's community page, and the post is gone from every feed.
- Deleting a post also removes its image from storage.
- If saving or deleting fails, the author sees a message and nothing is lost.

Out of scope:
- Changing or removing the image while editing (decided Dec 3, 2026). To change it, delete the post and post again.
- Edit and Delete in the feeds (home, community, profile). The post redesign (`feature/post-redesign`) plans a ⋯ menu on the shared card, and these can move into it.
- An "edited" label. The database already records `updated_at` when the author edits, so it can be shown later.
- Community owners and moderators deleting other people's posts.
- Changing a post's community, flair, or spoiler/NSFW setting.
- Editing comments.
- Removing image files that were uploaded before the move to R2.
- The other open items on #3.

## What exists
- Database: nothing to add. `public.posts` already has `grant update (flair_id, title, content, image_path, is_spoiler, is_nsfw)` and `grant delete` for `authenticated`, the policies "Authors can edit their posts" and "Authors can delete their posts", and a trigger that sets `updated_at` when the author edits.
- Deleting a post row also deletes its comments, votes, and notifications (`on delete cascade`).
- `lib/posts/actions.ts`: `createPost`, with the title and body checks to reuse.
- `lib/posts/queries.ts`: `getPost(id)` loads one post with its author and community. It doesn't return `author_id` yet.
- `app/posts/[id]/page.tsx`: the post page, which already loads the viewer with `getViewer()`.
- `app/posts/new/create-post-form.tsx`: the form fields and styles to match.
- `lib/storage/r2.ts` `deleteObject(key)` and `lib/posts/image-key.ts` `isOwnImageKey(userId, key)`.
- `app/communities/[id]/join-button.tsx`: the pattern for a client button that calls a Server Action and shows an error.

## Plan
1. **`lib/posts/queries.ts`:** `getPost` also selects `author_id`, and `PostDetail` gets `author_id: string | null`.
2. **`lib/posts/actions.ts`:**
   - Move the title and body checks from `createPost` into a helper in the same file, used by both `createPost` and `updatePost`. No change in behavior for `createPost`.
   - `updatePost({ postId, title, content })`: checks the user with `getClaims()`, checks the id and the text, then updates `title` and `content` where the id matches and `author_id` is the user. If no row comes back, it returns an error. Refreshes `/posts/{id}`.
   - `deletePost(postId)`: checks the user with `getUser()`, since it deletes data. Deletes the row where the id matches and `author_id` is the user, and reads back `image_path`. If no row comes back, it returns an error. Then removes the image with `deleteObject()` when `isOwnImageKey()` accepts the key. A failed image delete is logged and doesn't undo the post delete.
3. **`app/posts/[id]/edit/page.tsx`** (new, server): loads the viewer and the post. A signed-out visitor goes to `/login?next=/posts/{id}/edit`. A post that doesn't exist, or that belongs to someone else, shows the not-found page. Shows the community name, the form, and the post's image with a note that it can't be changed here.
4. **`app/posts/[id]/edit/edit-post-form.tsx`** (new, client): title and body fields with the same counters and limits as the create form. Save is disabled until something has changed and the title isn't blank. Cancel goes back to the post. On success it goes to `/posts/{id}`.
5. **`components/posts/post-owner-actions.tsx`** (new, client): an "Edit" link and a "Delete" button. Delete first shows "Delete this post and its comments? This can't be undone." with Delete and Cancel. Shows an error if the delete fails. On success it goes to the community page (or Home for a profile post).
6. **`app/posts/[id]/page.tsx`:** in the row under the post that shows the upvotes, render `PostOwnerActions` when the viewer is the post's author.

Data shapes:
- `updatePost(input: { postId: string; title: string; content: string }): Promise<{ ok: true } | { ok: false; error: string }>`
- `deletePost(postId: string): Promise<{ ok: true } | { ok: false; error: string }>`
- `PostOwnerActions` props: `{ postId: string; afterDeleteHref: string }`
- `EditPostForm` props: `{ postId: string; initialTitle: string; initialContent: string; imageUrl: string | null }`

Auth:
- Only a post's author can edit or delete it.
- The edit page checks the viewer and that they are the author.
- `updatePost` and `deletePost` each check the user themselves and match on `author_id`. The database policies apply the same rule.
- The buttons only render for the author. Signed-out visitors and other users see the post page as it is today.

Database changes: none.

New dependencies: none.

## Verification
Checked on Dec 3, 2026:
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass. The build lists the new `/posts/[id]/edit` route.
- Signed out, in `npm run dev`: the post page loads with no Edit or Delete. `/posts/{id}/edit` goes to `/login?next=/posts/{id}/edit`. An id that isn't a UUID shows not found.
- Signed in as the author (Dominic): edited a post and saved it, then deleted it and landed on its community page. Save stays disabled until something is changed.
- Deleting a post with an image (Dominic): created a post with an image, edited it, and deleted it. Afterwards the R2 bucket held only the one file that another post still uses, so the deleted post's image was removed. The server logged no storage errors.
- Signed in, opening `/posts/{id}/edit` for another user's post (Dominic): shows the not-found page.
- A blank title (Dominic): Save stays disabled, even when the body text has changed.

## Notes
- `feature/post-redesign` (not merged, no PR yet) rewrites `app/posts/[id]/page.tsx` and also adds `author_id` to `getPost`. Whichever merges second has two small conflicts to fix there. Everything else in this story is in new files or in `lib/posts/actions.ts`, which that branch doesn't touch.
- That branch's doc lists editing and deleting posts as its author's next story, so the team should know this one is taken.
- Changes from the plan while building:
  - `EditPostForm` also takes `imageUrl`, so the image and its note sit between the fields and the buttons.
  - `deletePost` doesn't call `revalidatePath`. That would re-render the page the author is on, which is the deleted post, before the browser leaves it. `PostOwnerActions` goes to the community page and refreshes instead.

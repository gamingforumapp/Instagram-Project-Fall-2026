# Create a community

**Status:** READY FOR PR
**Issue:** none (#5 "Create a forum" is closed; a forum is a community, see `docs/database/schema.dbml`)
**Branch:** feature/create-community

## Scope
Problem: Nobody can start a community from the site. The two that exist were added to the database by hand, so the site can't be filled with real communities without editing the database.

Done when:
- A signed-in user sees a "Create community" button on `/communities`.
- The button opens `/communities/new`, a form with a name (required) and a description (optional).
- Creating a community opens its page. The creator is its owner, and can post in it right away.
- The new community shows on `/communities` and on the home page.
- A name that is too short, too long, or already taken shows a clear message, and nothing is created.
- A signed-out visitor doesn't see the button, and `/communities/new` sends them to the login page.

Out of scope:
- Linking a community to a game. The `games` table is empty.
- Editing or deleting a community, and renaming it. The database allows the owner to edit the description and delete the community, but no page does it yet.
- Icons, banners, flairs, and moderators.
- Limits on how many communities one person can create.

## What exists
- Database: nothing to add. `public.communities` already has `grant insert (name, description, game_id, created_by)` for `authenticated` and the policy "Users can create communities as themselves".
- The trigger `on_community_created` adds the creator to `community_members` with the role `owner`.
- Checks in the database: the name is 3 to 100 characters and unique ignoring case (`communities_name_lower_key`). The description is up to 1,000 characters.
- `lib/communities/actions.ts`: `joinCommunity` and `leaveCommunity`, with the `getSignedInUserId()` helper and the `UNIQUE_VIOLATION` code to reuse.
- `app/communities/page.tsx`: the list page, which already loads the viewer.
- `app/communities/[id]/page.tsx`: already shows "You own this community" and the "Create post" link to an owner.
- `app/posts/new/` and `app/posts/[id]/edit/`: the form layout and styles to match.

## Plan
1. **`lib/communities/constants.ts`** (new, no server imports): the name and description length limits, shared by the form and the Server Action.
2. **`lib/communities/actions.ts`:** `createCommunity({ name, description })`. Checks the user with `getClaims()`, trims and checks the name and description, then inserts the row with `created_by` set to the user and reads back the new id. A name that is already taken returns "A community with that name already exists." Refreshes `/communities`.
3. **`app/communities/new/page.tsx`** (new, server): loads the viewer. A signed-out visitor goes to `/login?next=/communities/new`. Shows the heading, a short note that the creator becomes the owner, and the form.
4. **`app/communities/new/create-community-form.tsx`** (new, client): a name field and a description field, each with a character counter. Create is disabled until the name has at least 3 characters. Cancel goes back to `/communities`. On success it opens `/communities/{id}`.
5. **`app/communities/page.tsx`:** a "Create community" button next to the heading, shown to signed-in users.

Data shapes:
- `createCommunity(input: { name: string; description: string }): Promise<{ ok: true; communityId: string } | { ok: false; error: string }>`
- An empty description is saved as `null`.

Auth:
- Any signed-in user can create a community. Signed-out visitors can't.
- The page checks the viewer, and `createCommunity` checks the user itself. The database policy only accepts a row whose `created_by` is the signed-in user.

Database changes: none.

New dependencies: none.

## Verification
Checked on Dec 4, 2026:
- `npm run lint`, `npx tsc --noEmit`, and `npm run build` pass. The build lists the new `/communities/new` route.
- Signed out, in `npm run dev`: `/communities` has no "Create community" button, `/communities/new` goes to `/login?next=/communities/new`, and an existing community page still loads.
- Signed in (Dominic): the button opened the form, and creating a community opened its page. The new community shows on `/communities` and on the home page.
- A second attempt with a name that already exists created nothing. The database still held one community with that name afterwards.

Not checked:
- Creating a post in the new community.

## Notes
- A community can't be renamed or deleted from the site after it is created, so names used for real content should be checked before submitting.

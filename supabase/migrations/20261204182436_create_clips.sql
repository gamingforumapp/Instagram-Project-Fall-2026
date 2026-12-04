-- =============================================================================
-- CLIPS (a video shared through a post)
--
-- Each clip belongs to exactly one post, so it gets the post's comments, votes,
-- feeds and search. The video file is stored in Cloudflare R2, not Supabase
-- Storage. storage_path is its R2 key: {uploader_id}/{uuid}.mp4 or .webm.
--
-- Users can add a clip to their own post. They cannot change or delete a clip:
-- it is deleted together with its post (on delete cascade).
-- game_id and thumbnail_path are not writable by users yet. The stories that
-- use them add the grants.
-- =============================================================================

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
  -- 50 MB. Keep in step with the clip size limit in the upload action.
  constraint clips_size_in_range check (size_bytes > 0 and size_bytes <= 52428800),
  constraint clips_duration_positive check (duration_seconds is null or duration_seconds > 0),
  constraint clips_storage_path_format check (
    storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|webm)$'
  )
);

comment on column public.clips.post_id is 'Each clip is shared through one post';
comment on column public.clips.uploader_id is
  'NULL after the uploader deletes their account and chooses to keep their posts';
comment on column public.clips.storage_path is 'R2 key: {uploader_id}/{uuid}.mp4 or .webm';

-- post_id already has an index from its unique constraint.
create index clips_game_feed_idx on public.clips (game_id, created_at);
create index clips_uploader_idx on public.clips (uploader_id, created_at);

alter table public.clips enable row level security;
revoke all on public.clips from anon, authenticated;
grant select on public.clips to anon, authenticated;
-- Users choose these columns. id and created_at are set by the database.
grant insert (post_id, uploader_id, storage_path, size_bytes, duration_seconds)
  on public.clips to authenticated;
grant select, insert, update, delete on public.clips to service_role;

-- Every post is public, so its clip is too (same rule as "Anyone can view posts").
create policy "Anyone can view clips"
  on public.clips for select
  to anon, authenticated
  using (true);

-- Add a clip as yourself, to your own post, with a file in your own folder.
create policy "Users can add a clip to their own post"
  on public.clips for insert
  to authenticated
  with check (
    uploader_id = (select auth.uid())
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
    and exists (
      select 1 from public.posts as p
      where p.id = clips.post_id
        and p.author_id = (select auth.uid())
    )
  );

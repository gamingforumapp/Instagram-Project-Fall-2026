-- Send changes to posts (such as upvote_count and downvote_count) to browsers
-- through Supabase Realtime, so vote counts update live for everyone viewing a post.
-- posts is already readable by anon and authenticated, so this shares nothing new.
-- No tables, columns, grants or policies change.
alter publication supabase_realtime add table public.posts;

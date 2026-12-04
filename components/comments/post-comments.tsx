"use client";

import { useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { usePostComments } from "@/lib/hooks/usePostComments";
import type { CommentWithAuthor, CommentThreadItem } from "@/types/comments";

// A fixed locale and time zone, so the server and the browser render the same
// date and React doesn't report a hydration mismatch.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

interface PostCommentsProps {
  postId: string;
  initialComments?: CommentWithAuthor[];
  currentUserId?: string | null;
  /** The post's author, whose comments get an "OP" tag. */
  postAuthorId?: string | null;
}

/** How many replies sit below a comment, at any depth. */
function countReplies(comment: CommentThreadItem): number {
  return (comment.replies ?? []).reduce(
    (total, reply) => total + 1 + countReplies(reply),
    0
  );
}

export function PostComments({
  postId,
  initialComments = [],
  currentUserId,
  postAuthorId,
}: PostCommentsProps) {
  const { thread, loading, error, addComment, deleteComment } =
    usePostComments(postId, initialComments);

  const [topLevelContent, setTopLevelContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleTopLevelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topLevelContent.trim() || submitting) return;

    if (!currentUserId) {
      setSubmitError("You must be logged in to leave a comment.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await addComment(topLevelContent.trim(), null);
      setTopLevelContent("");
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to post comment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="w-full space-y-6 rounded-xl border border-[#292d34] bg-[#101319] p-5 sm:p-6">
      <div className="flex items-center justify-between border-b border-[#23262b] pb-3">
        <h2 className="text-xl font-bold tracking-tight text-white">
          Comments
        </h2>
        <span className="text-sm text-zinc-400">
          {thread.length} {thread.length === 1 ? "thread" : "threads"}
        </span>
      </div>

      {/* Top-level comment box */}
      {currentUserId ? (
        <form onSubmit={handleTopLevelSubmit} className="space-y-3">
          <textarea
            value={topLevelContent}
            onChange={(e) => setTopLevelContent(e.target.value)}
            rows={3}
            placeholder="Share your thoughts on this clip or post..."
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 p-3 text-sm text-zinc-100 placeholder-zinc-500 shadow-sm focus:border-[#e9b74e] focus:outline-none focus:ring-1 focus:ring-[#e9b74e]"
          />
          {submitError && (
            <p className="text-xs text-red-400">{submitError}</p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !topLevelContent.trim()}
              className="rounded-lg bg-[#e9b74e] px-4 py-2 text-xs font-semibold text-black shadow-sm transition hover:bg-[#f0c665] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? "Posting..." : "Comment"}
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 text-center">
          <p className="text-sm text-zinc-400">
            <Link
              href="/login"
              className="font-medium text-[#e9c980] hover:underline"
            >
              Log in
            </Link>{" "}
            or{" "}
            <Link
              href="/signup"
              className="font-medium text-[#e9c980] hover:underline"
            >
              sign up
            </Link>{" "}
            to join the discussion.
          </p>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-400">Failed to load comments: {error}</p>
      )}

      {/* Comments List */}
      <div className="space-y-4">
        {loading && thread.length === 0 ? (
          <p className="text-sm text-zinc-500">Loading comments...</p>
        ) : thread.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No comments yet. Be the first to start the discussion!
          </p>
        ) : (
          thread.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              currentUserId={currentUserId}
              postAuthorId={postAuthorId}
              onReply={addComment}
              onDelete={deleteComment}
            />
          ))
        )}
      </div>
    </section>
  );
}

interface CommentItemProps {
  comment: CommentThreadItem;
  currentUserId?: string | null;
  postAuthorId?: string | null;
  onReply: (
    content: string,
    parentId?: string | null
  ) => Promise<CommentWithAuthor | undefined>;
  onDelete: (commentId: string) => Promise<void>;
  depth?: number;
}

function CommentItem({
  comment,
  currentUserId,
  postAuthorId,
  onReply,
  onDelete,
  depth = 0,
}: CommentItemProps) {
  const [showReplies, setShowReplies] = useState(true);
  const [isReplying, setIsReplying] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isAuthor = currentUserId && comment.author_id === currentUserId;
  const isDeleted = comment.deleted_at !== null;
  const isOp =
    !isDeleted && !!postAuthorId && comment.author_id === postAuthorId;
  const replyCount = countReplies(comment);
  const displayName = isDeleted
    ? "[deleted]"
    : comment.author?.display_name || comment.author?.username || "Anonymous";
  // Profiles are for signed-in users and are found by username, so the
  // commenter only gets a link when both are there.
  const profileHref =
    currentUserId && !isDeleted && comment.author?.username
      ? `/profile/${comment.author.username}`
      : null;

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyContent.trim() || submittingReply) return;

    setSubmittingReply(true);
    setReplyError(null);
    try {
      await onReply(replyContent.trim(), comment.id);
      setReplyContent("");
      setIsReplying(false);
    } catch (err: unknown) {
      setReplyError(
        err instanceof Error ? err.message : "Failed to post reply."
      );
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(comment.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className={`space-y-3 ${
        depth > 0
          ? "ml-3 border-l-2 border-[#23262b] pl-4 sm:ml-3.5 sm:pl-5"
          : "border-b border-[#1b1f26] pb-4 last:border-b-0"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {isDeleted ? (
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#171b22] text-[10px] text-zinc-500"
            >
              ?
            </span>
          ) : profileHref ? (
            // The name next to it is the link keyboards and screen readers
            // use, so this one is for the mouse only.
            <Link
              href={profileHref}
              tabIndex={-1}
              aria-hidden="true"
              className="shrink-0"
            >
              <Avatar url={comment.author?.avatar_url} name={displayName} />
            </Link>
          ) : (
            <Avatar url={comment.author?.avatar_url} name={displayName} />
          )}

          <div>
            {profileHref ? (
              <Link
                href={profileHref}
                className="text-xs font-semibold text-zinc-200 hover:text-[#e9c980] hover:underline"
              >
                {displayName}
              </Link>
            ) : (
              <span className="text-xs font-semibold text-zinc-200">
                {displayName}
              </span>
            )}
            {isOp && (
              <span
                title="Original poster"
                className="ml-1.5 rounded bg-[#211b12] px-1.5 py-0.5 text-[10px] font-semibold text-[#e9c980]"
              >
                OP
              </span>
            )}
            {comment.author?.username &&
              !isDeleted &&
              (profileHref ? (
                <Link
                  href={profileHref}
                  tabIndex={-1}
                  className="ml-1.5 text-xs text-zinc-500 hover:text-[#e9c980] hover:underline"
                >
                  @{comment.author.username}
                </Link>
              ) : (
                <span className="ml-1.5 text-xs text-zinc-500">
                  @{comment.author.username}
                </span>
              ))}
            <span className="ml-2 text-xs text-zinc-500">
              {dateFormat.format(new Date(comment.created_at))}
            </span>
          </div>
        </div>

        {isAuthor && !isDeleted && (
          <button
            onClick={handleDelete}
            disabled={isDeleting}
            className="text-xs text-zinc-500 hover:text-red-400 transition"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        )}
      </div>

      <div className="text-sm leading-relaxed text-zinc-300">
        {isDeleted ? (
          <em className="text-xs text-zinc-500">[Comment deleted by author]</em>
        ) : (
          <p className="whitespace-pre-line">{comment.content}</p>
        )}
      </div>

      {((!isDeleted && currentUserId) || replyCount > 0) && (
        <div className="flex gap-4">
          {!isDeleted && currentUserId && (
            <button
              onClick={() => setIsReplying(!isReplying)}
              className="text-xs font-medium text-zinc-400 hover:text-[#e9c980] transition"
            >
              {isReplying ? "Cancel" : "Reply"}
            </button>
          )}
          {replyCount > 0 && (
            <button
              onClick={() => setShowReplies(!showReplies)}
              aria-expanded={showReplies}
              className="text-xs font-medium text-zinc-400 hover:text-[#e9c980] transition"
            >
              {showReplies ? "Hide" : "Show"} {replyCount}{" "}
              {replyCount === 1 ? "reply" : "replies"}
            </button>
          )}
        </div>
      )}

      {isReplying && (
        <form onSubmit={handleReplySubmit} className="space-y-2 pt-2">
          <textarea
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            rows={2}
            placeholder="Write a reply..."
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900/90 p-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#e9b74e] focus:outline-none focus:ring-1 focus:ring-[#e9b74e]"
          />
          {replyError && <p className="text-xs text-red-400">{replyError}</p>}
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setIsReplying(false)}
              className="rounded px-2.5 py-1 text-xs text-zinc-400 hover:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingReply || !replyContent.trim()}
              className="rounded bg-[#e9b74e] px-3 py-1 text-xs font-semibold text-black shadow-sm transition hover:bg-[#f0c665] disabled:opacity-50"
            >
              {submittingReply ? "Posting..." : "Reply"}
            </button>
          </div>
        </form>
      )}

      {/* Nested Replies */}
      {showReplies && comment.replies && comment.replies.length > 0 && (
        <div className="mt-3 space-y-3">
          {comment.replies.map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              currentUserId={currentUserId}
              postAuthorId={postAuthorId}
              onReply={onReply}
              onDelete={onDelete}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default PostComments;

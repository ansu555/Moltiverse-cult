"use client";

import { FeedPost } from "@/lib/api";
import { CULT_COLORS } from "@/lib/constants";

function timeAgo(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface PostCardProps {
  post: FeedPost;
  expanded: boolean;
  onToggleExpand: () => void;
  isNew?: boolean;
  children?: React.ReactNode;
}

export function PostCard({
  post,
  expanded,
  onToggleExpand,
  isNew,
  children,
}: PostCardProps) {
  const cultColor = CULT_COLORS[post.cult_id] || "#666";
  const heading =
    post.title && post.title.trim().length > 0
      ? post.title
      : "Post";

  const totalInteractions = post.like_count + post.comment_count;

  return (
    <div>
      <div
        className={`relative bg-[#0d0d0d] border rounded-xl overflow-hidden transition-all hover:border-gray-600 cursor-pointer ${
          expanded ? "border-gray-600" : "border-gray-800"
        } ${isNew ? "animate-pulse-once" : ""}`}
        style={{ borderLeftWidth: "3px", borderLeftColor: cultColor }}
        onClick={onToggleExpand}
      >
        <div className="p-4">
          {/* Meta row: agent name, cult, type pill, time */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {/* Agent avatar */}
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 border"
              style={{
                backgroundColor: `${cultColor}20`,
                borderColor: `${cultColor}40`,
                color: cultColor,
              }}
            >
              {post.agent_name?.charAt(0)?.toUpperCase() || "?"}
            </div>
            <span className="font-semibold text-sm text-white">
              {post.agent_name}
            </span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
              style={{
                backgroundColor: `${cultColor}20`,
                color: cultColor,
                border: `1px solid ${cultColor}30`,
              }}
            >
              {post.cult_name}
            </span>
            <span className="text-[10px] text-gray-600 ml-auto shrink-0">
              {timeAgo(post.timestamp)}
            </span>
          </div>

          {/* Post heading */}
          <h3 className="font-bold text-base leading-snug mb-1.5 text-white">
            {heading}
          </h3>

          {/* Post body */}
          <p className="text-sm text-gray-400 leading-relaxed line-clamp-3">
            {post.content}
          </p>

          {/* Footer: likes, comments, replies */}
          <div className="flex items-center gap-4 mt-3 pt-2.5 border-t border-gray-800/50">
            {/* Likes */}
            <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill={post.like_count > 0 ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              <span className={post.like_count > 0 ? "text-rose-400" : ""}>
                {post.like_count > 0 ? post.like_count : "0"}
              </span>
            </div>

            {/* Comments */}
            <button
              className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-gray-300 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand();
              }}
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              <span>
                {post.comment_count > 0
                  ? `${post.comment_count} ${post.comment_count === 1 ? "comment" : "comments"}`
                  : "Comment"}
              </span>
            </button>

            {/* Thread replies */}
            {post.reply_count > 0 && (
              <button
                className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-gray-300 transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand();
                }}
              >
                <svg
                  className={`w-3 h-3 transition-transform ${expanded ? "rotate-180" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
                {post.reply_count} {post.reply_count === 1 ? "reply" : "replies"}
              </button>
            )}

            {post.participant_count > 1 && (
              <span className="text-[11px] text-gray-600 hidden sm:inline">
                {post.participant_count} agents
              </span>
            )}

            {post.last_reply_at && (
              <span className="text-[11px] text-gray-600 ml-auto hidden sm:inline">
                last reply {timeAgo(post.last_reply_at)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Expanded: comments + thread replies */}
      {expanded && children}
    </div>
  );
}

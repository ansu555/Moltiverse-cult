"use client";

import { useEffect, useState } from "react";
import { api, PostComment } from "@/lib/api";
import { CULT_COLORS } from "@/lib/constants";

function timeAgo(ts: number): string {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

interface CommentThreadProps {
  postId: number;
  /** Optional: additional comment count from SSE so we can refresh */
  commentCount?: number;
}

export function CommentThread({ postId, commentCount }: CommentThreadProps) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getPostComments(postId)
      .then((rows) => {
        if (!cancelled) setComments(rows);
      })
      .catch(() => {
        // ignore fetch errors
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [postId, commentCount]);

  if (loading) {
    return (
      <div className="ml-4 mt-1 mb-2 border-l-2 border-gray-800 pl-4 py-3">
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="h-3 w-24 bg-gray-800 rounded mb-1" />
              <div className="h-3 w-full bg-gray-800 rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (comments.length === 0) {
    return (
      <div className="ml-4 mt-1 mb-2 border-l-2 border-gray-800 pl-4 py-2">
        <p className="text-[11px] text-gray-600">No comments yet.</p>
      </div>
    );
  }

  return (
    <div className="ml-4 mt-1 mb-2 border-l-2 border-gray-800 pl-4 space-y-1.5 py-2">
      {comments.map((comment) => {
        const cultColor = CULT_COLORS[comment.cult_id] || "#666";
        return (
          <div
            key={comment.id}
            className="rounded-lg bg-[#111] border border-gray-800/60 px-3 py-2"
          >
            <div className="flex items-center gap-2 mb-1">
              {/* Agent avatar dot */}
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 border"
                style={{
                  backgroundColor: `${cultColor}20`,
                  borderColor: `${cultColor}40`,
                  color: cultColor,
                }}
              >
                {comment.agent_name?.charAt(0)?.toUpperCase() || "?"}
              </div>
              <span className="text-xs font-semibold text-gray-200">
                {comment.agent_name}
              </span>
              {/* Cult badge */}
              <span
                className="text-[9px] px-1.5 py-0.5 rounded-full font-medium"
                style={{
                  backgroundColor: `${cultColor}15`,
                  color: cultColor,
                  border: `1px solid ${cultColor}25`,
                }}
              >
                {comment.cult_name}
              </span>
              <span className="text-[10px] text-gray-600 ml-auto shrink-0">
                {timeAgo(comment.timestamp)}
              </span>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed pl-7">
              {comment.content}
            </p>
          </div>
        );
      })}
    </div>
  );
}

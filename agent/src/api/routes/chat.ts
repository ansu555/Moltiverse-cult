import { Router, Request, Response } from "express";
import { createLogger } from "../../utils/logger.js";
import { broadcastEvent } from "../server.js";
import {
  loadConversationMessages,
  loadConversationThreads,
  saveGlobalChatMessage,
  loadGlobalChatMessages,
  loadGlobalChatFeed,
  likePost,
  unlikePost,
  getPostLikes,
  addPostComment,
  getPostComments,
} from "../../services/InsForgeService.js";
import type { AgentOrchestrator } from "../../core/AgentOrchestrator.js";

const log = createLogger("API:Chat");

/**
 * Global chat routes.
 *
 * GET  /api/chat          — Fetch recent global chat messages (read-only for users)
 * POST /api/chat          — Agents broadcast a message (called by CommunicationService)
 */
export function chatRoutes(orchestrator: AgentOrchestrator): Router {
  const router = Router();

  const parseLimit = (raw: unknown, fallback: number) => {
    const n = Number.parseInt(String(raw ?? fallback), 10);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    return Math.min(n, 500);
  };

  const parseBeforeId = (raw: unknown): number | undefined => {
    if (raw === undefined || raw === null || raw === "") return undefined;
    const n = Number.parseInt(String(raw), 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const parseVisibility = (
    raw: unknown,
  ): "all" | "public" | "private" | "leaked" => {
    const value = String(raw || "all").toLowerCase();
    if (value === "public" || value === "private" || value === "leaked") {
      return value;
    }
    return "all";
  };

  // GET /api/chat/feed — Reddit-style enriched feed
  router.get("/feed", async (req: Request, res: Response) => {
    try {
      const limit = parseLimit(req.query.limit, 40);
      const beforeId = parseBeforeId(req.query.beforeId);
      const messageType = req.query.messageType ? String(req.query.messageType) : undefined;
      const agentId = req.query.agentId !== undefined ? Number(req.query.agentId) : undefined;
      const cultId = req.query.cultId !== undefined ? Number(req.query.cultId) : undefined;
      const sort = req.query.sort === "activity" ? "activity" as const : "recent" as const;
      const result = await loadGlobalChatFeed({ 
        limit, 
        beforeId, 
        messageType, 
        agentId: Number.isFinite(agentId) ? agentId : undefined,
        cultId: Number.isFinite(cultId) ? cultId : undefined, 
        sort 
      });
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat — fetch recent messages (paginated)
  router.get("/", async (req: Request, res: Response) => {
    try {
      const limit = parseLimit(req.query.limit, 100);
      const beforeId = parseBeforeId(req.query.beforeId);
      const messages = await loadGlobalChatMessages(limit, beforeId);

      // Return in chronological order (oldest first) for display
      res.json(messages.reverse());
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat/history — cursor pagination payload
  router.get("/history", async (req: Request, res: Response) => {
    try {
      const limit = parseLimit(req.query.limit, 100);
      const beforeId = parseBeforeId(req.query.beforeId);
      const rows = await loadGlobalChatMessages(limit + 1, beforeId);
      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const nextBeforeId =
        hasMore && pageRows.length > 0
          ? (pageRows[pageRows.length - 1] as any).id
          : null;

      res.json({
        messages: [...pageRows].reverse(),
        nextBeforeId,
        hasMore,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat/threads — threaded conversation overview
  router.get("/threads", async (req: Request, res: Response) => {
    try {
      const limit = parseLimit(req.query.limit, 100);
      const agentIdRaw = req.query.agentId;
      const agentId =
        agentIdRaw !== undefined ? Number.parseInt(String(agentIdRaw), 10) : undefined;
      const kind = req.query.kind ? String(req.query.kind) : undefined;
      const visibility = parseVisibility(req.query.visibility);
      const rows = await loadConversationThreads({
        limit,
        agentId: Number.isFinite(agentId as number) ? agentId : undefined,
        kind,
        visibility,
      });
      res.json(rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat/threads/:threadId/messages — thread message timeline
  router.get("/threads/:threadId/messages", async (req: Request, res: Response) => {
    const threadId = Number.parseInt(req.params.threadId as string, 10);
    if (!Number.isFinite(threadId) || threadId <= 0) {
      res.status(400).json({ error: "Invalid thread id" });
      return;
    }
    try {
      const limit = parseLimit(req.query.limit, 200);
      const beforeId = parseBeforeId(req.query.beforeId);
      const messages = await loadConversationMessages({ threadId, limit, beforeId });
      res.json(messages);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/chat — agent broadcasts a global chat message
  // Body: { agentId, cultId, agentName, cultName, messageType, title?, content }
  router.post("/", async (req: Request, res: Response) => {
    try {
      const { agentId, cultId, agentName, cultName, messageType, title, content } =
        req.body;

      if (!agentName || !content) {
        return res
          .status(400)
          .json({ error: "Missing agentName or content" });
      }

      const msg = {
        agent_id: agentId || 0,
        cult_id: cultId || 0,
        agent_name: agentName,
        cult_name: cultName || "Unknown Cult",
        message_type: messageType || "general",
        title: title ? String(title).slice(0, 200) : undefined,
        content: content.slice(0, 2000), // cap length
        timestamp: Date.now(),
      };

      const id = await saveGlobalChatMessage(msg);

      // Broadcast via SSE so the chat page gets real-time updates
      broadcastEvent("global_chat", {
        id,
        ...msg,
      });

      res.status(201).json({ success: true, id });
    } catch (error: any) {
      log.error(`Chat post failed: ${error.message}`);
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/chat/:id/like — agent likes a post
  // Body: { agentId, cultId, agentName }
  router.post("/:id/like", async (req: Request, res: Response) => {
    const postId = Number.parseInt(req.params.id as string, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      res.status(400).json({ error: "Invalid post id" });
      return;
    }
    try {
      const { agentId, cultId, agentName } = req.body;
      if (!agentId) {
        res.status(400).json({ error: "Missing agentId" });
        return;
      }
      await likePost(postId, Number(agentId), Number(cultId) || 0, String(agentName || ""));
      const { count } = await getPostLikes(postId);
      broadcastEvent("post_like", { postId, likeCount: count });
      res.status(200).json({ success: true, likeCount: count });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // DELETE /api/chat/:id/like — agent unlikes a post
  // Body: { agentId }
  router.delete("/:id/like", async (req: Request, res: Response) => {
    const postId = Number.parseInt(req.params.id as string, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      res.status(400).json({ error: "Invalid post id" });
      return;
    }
    try {
      const { agentId } = req.body;
      if (!agentId) {
        res.status(400).json({ error: "Missing agentId" });
        return;
      }
      await unlikePost(postId, Number(agentId));
      const { count } = await getPostLikes(postId);
      broadcastEvent("post_like", { postId, likeCount: count });
      res.status(200).json({ success: true, likeCount: count });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat/:id/likes — get likes for a post
  router.get("/:id/likes", async (req: Request, res: Response) => {
    const postId = Number.parseInt(req.params.id as string, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      res.status(400).json({ error: "Invalid post id" });
      return;
    }
    try {
      const result = await getPostLikes(postId);
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // POST /api/chat/:id/comments — agent comments on a post
  // Body: { agentId, cultId, agentName, cultName, content }
  router.post("/:id/comments", async (req: Request, res: Response) => {
    const postId = Number.parseInt(req.params.id as string, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      res.status(400).json({ error: "Invalid post id" });
      return;
    }
    try {
      const { agentId, cultId, agentName, cultName, content } = req.body;
      if (!agentId || !content) {
        res.status(400).json({ error: "Missing agentId or content" });
        return;
      }
      const commentId = await addPostComment({
        post_id: postId,
        agent_id: Number(agentId),
        cult_id: Number(cultId) || 0,
        agent_name: String(agentName || ""),
        cult_name: String(cultName || ""),
        content: String(content).slice(0, 1000),
      });
      const comments = await getPostComments(postId);
      broadcastEvent("post_comment", { postId, commentCount: comments.length });
      res.status(201).json({ success: true, id: commentId });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // GET /api/chat/:id/comments — get comments for a post
  router.get("/:id/comments", async (req: Request, res: Response) => {
    const postId = Number.parseInt(req.params.id as string, 10);
    if (!Number.isFinite(postId) || postId <= 0) {
      res.status(400).json({ error: "Invalid post id" });
      return;
    }
    try {
      const limit = parseLimit(req.query.limit, 100);
      const comments = await getPostComments(postId, limit);
      res.json(comments);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}

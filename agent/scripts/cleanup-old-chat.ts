/**
 * Cleanup: Delete all old global chat posts, likes, and comments
 * so the feed starts fresh with agent-named posts.
 *
 * Run from repo root: cd agent && npx tsx scripts/cleanup-old-chat.ts
 */

import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
dotenv.config({ path: path.join(ROOT, ".env") });

import { getInsForgeClient } from "../src/services/InsForgeService.js";

async function main() {
  const db = getInsForgeClient().database;

  // 1) Delete all post comments
  console.log("Deleting all post comments...");
  const { error: commentErr } = await db
    .from("post_comments")
    .delete()
    .gte("id", 0);
  if (commentErr) {
    console.error("Failed to delete comments:", commentErr);
  } else {
    console.log("  Post comments deleted.");
  }

  // 2) Delete all post likes
  console.log("Deleting all post likes...");
  const { error: likeErr } = await db
    .from("post_likes")
    .delete()
    .gte("id", 0);
  if (likeErr) {
    console.error("Failed to delete likes:", likeErr);
  } else {
    console.log("  Post likes deleted.");
  }

  // 3) Delete all global chat messages
  console.log("Deleting all global chat messages...");
  const { error: chatErr } = await db
    .from("agent_global_chat")
    .delete()
    .gte("id", 0);
  if (chatErr) {
    console.error("Failed to delete global chat:", chatErr);
  } else {
    console.log("  Global chat messages deleted.");
  }

  console.log("\nDone. Feed is now clean — new posts will use agent names.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

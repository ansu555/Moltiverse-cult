#!/usr/bin/env tsx
/**
 * Test API keys to verify they're working correctly
 */

import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(ROOT, ".env") });

const AGENT_API_KEY = process.env.AGENT_API_KEY || process.env.XAI_API_KEY || "";
const AGENT_BASE_URL = process.env.AGENT_BASE_URL || process.env.XAI_BASE_URL || "https://openrouter.ai/api/v1";
const AGENT_MODEL = process.env.AGENT_MODEL || process.env.XAI_MODEL || "openrouter/aurora-alpha";

const INSFORGE_BASE_URL = process.env.INSFORGE_BASE_URL || "";
const INSFORGE_ANON_KEY = process.env.INSFORGE_ANON_KEY || "";
const INSFORGE_API_KEY = process.env.INSFORGE_API_KEY || "";

// Colors for terminal output
const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
};

function log(message: string, color: keyof typeof colors = "reset") {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title: string) {
  console.log("\n" + "=".repeat(60));
  log(title, "cyan");
  console.log("=".repeat(60));
}

async function testOpenRouterAPI() {
  logSection("Testing OpenRouter API Key (LLM)");

  if (!AGENT_API_KEY) {
    log("❌ AGENT_API_KEY not set in .env", "red");
    return false;
  }

  log(`API Key: ${AGENT_API_KEY.slice(0, 20)}...${AGENT_API_KEY.slice(-10)}`, "blue");
  log(`Base URL: ${AGENT_BASE_URL}`, "blue");
  log(`Model: ${AGENT_MODEL}`, "blue");
  console.log();

  try {
    log("Making test API call...", "yellow");
    const response = await fetch(`${AGENT_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${AGENT_API_KEY}`,
      },
      body: JSON.stringify({
        model: AGENT_MODEL,
        messages: [
          {
            role: "user",
            content: "Say 'API test successful' in exactly 3 words.",
          },
        ],
        max_tokens: 20,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      log(`❌ API call failed: HTTP ${response.status}`, "red");
      log(`Error: ${errorText.slice(0, 200)}`, "red");
      return false;
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content?.trim() || "";

    log(`✅ API call successful!`, "green");
    log(`Response: "${reply}"`, "green");
    log(`Model used: ${data.model || AGENT_MODEL}`, "blue");
    
    if (data.usage) {
      log(`Tokens used: ${data.usage.total_tokens || "N/A"}`, "blue");
    }

    return true;
  } catch (error: any) {
    log(`❌ Network error: ${error.message}`, "red");
    return false;
  }
}

async function testInsForgeConnection() {
  logSection("Testing InsForge Database Connection");

  if (!INSFORGE_BASE_URL) {
    log("❌ INSFORGE_BASE_URL not set in .env", "red");
    return false;
  }

  log(`Base URL: ${INSFORGE_BASE_URL}`, "blue");

  // Test with ANON_KEY first (preferred)
  if (INSFORGE_ANON_KEY) {
    log(`Using INSFORGE_ANON_KEY: ${INSFORGE_ANON_KEY.slice(0, 20)}...`, "blue");
    console.log();

    try {
      const { createClient } = await import("@insforge/sdk");
      const client = createClient({
        baseUrl: INSFORGE_BASE_URL,
        anonKey: INSFORGE_ANON_KEY,
      });

      const { data: agents, error } = await client.database
        .from("agents")
        .select("id, name, status")
        .limit(5);

      if (error) {
        log(`❌ InsForge connection failed with ANON_KEY`, "red");
        log(`Error: ${JSON.stringify(error)}`, "red");
      } else {
        log(`✅ InsForge connection successful with ANON_KEY!`, "green");
        const agentList = (agents as any[]) || [];
        log(`Can access agents table (found ${agentList.length} agents)`, "green");
        if (agentList.length > 0) {
          log(`Sample agents: ${agentList.map((a: any) => a.name).join(", ")}`, "blue");
        }
        return true;
      }
    } catch (error: any) {
      log(`❌ ANON_KEY test error: ${error.message}`, "red");
      if (error.stack) {
        log(`Stack: ${error.stack.split("\n")[0]}`, "yellow");
      }
    }
  } else {
    log("⚠️  INSFORGE_ANON_KEY not set", "yellow");
  }

  // Fallback to API_KEY if ANON_KEY failed or not set
  if (INSFORGE_API_KEY) {
    console.log();
    log(`Trying INSFORGE_API_KEY: ${INSFORGE_API_KEY.slice(0, 20)}...`, "blue");

    try {
      const { createClient } = await import("@insforge/sdk");
      const client = createClient({
        baseUrl: INSFORGE_BASE_URL,
        anonKey: INSFORGE_API_KEY,
      });

      const { data: agents, error } = await client.database
        .from("agents")
        .select("id, name, status")
        .limit(5);

      if (error) {
        log(`❌ InsForge connection failed with API_KEY`, "red");
        log(`Error: ${JSON.stringify(error)}`, "red");
        return false;
      } else {
        log(`✅ InsForge connection successful with API_KEY!`, "green");
        const agentList = (agents as any[]) || [];
        log(`Can access agents table (found ${agentList.length} agents)`, "green");
        if (agentList.length > 0) {
          log(`Sample agents: ${agentList.map((a: any) => a.name).join(", ")}`, "blue");
        }
        return true;
      }
    } catch (error: any) {
      log(`❌ API_KEY test error: ${error.message}`, "red");
      return false;
    }
  } else {
    log("❌ Neither INSFORGE_ANON_KEY nor INSFORGE_API_KEY is set", "red");
    return false;
  }
}

async function main() {
  console.log("\n");
  log("🔑 API Key Validation Test", "cyan");
  console.log();

  const results = {
    openRouter: false,
    insforge: false,
  };

  // Test OpenRouter API
  results.openRouter = await testOpenRouterAPI();

  // Test InsForge connection
  results.insforge = await testInsForgeConnection();

  // Summary
  logSection("Summary");
  log(`OpenRouter API (LLM): ${results.openRouter ? "✅ Working" : "❌ Failed"}`, results.openRouter ? "green" : "red");
  log(`InsForge Database: ${results.insforge ? "✅ Working" : "❌ Failed"}`, results.insforge ? "green" : "red");

  const allWorking = results.openRouter && results.insforge;
  console.log();
  if (allWorking) {
    log("🎉 All API keys are working correctly!", "green");
    process.exit(0);
  } else {
    log("⚠️  Some API keys are not working. Please check the errors above.", "yellow");
    process.exit(1);
  }
}

main().catch((error) => {
  log(`❌ Unexpected error: ${error.message}`, "red");
  console.error(error);
  process.exit(1);
});

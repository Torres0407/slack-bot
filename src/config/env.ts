import { z } from "zod";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config();

const envSchema = z.object({
  SLACK_BOT_TOKEN: z.string().optional(),
  SLACK_APP_TOKEN: z.string().optional(),
  SLACK_SIGNING_SECRET: z.string().optional(),
  
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SERVICE_KEY: z.string().optional(),
  
  ANTHROPIC_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  
  MCP_SERVER_URL: z.string().default("http://localhost:5000"),
  
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Environment validation failed:", parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;

// Print a nice system status block on startup
export function logSystemStatus() {
  console.log("\n==============================================");
  console.log("🛡️  CrisisRadar System Configuration Status  🛡️");
  console.log("==============================================");
  
  if (env.SLACK_BOT_TOKEN && env.SLACK_APP_TOKEN) {
    console.log("🔌 Slack: Connected (Socket Mode)");
  } else {
    console.log("🔌 Slack: ⚠️ Missing tokens. Running in Local Dry-Run / Test Mode.");
  }
  
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) {
    console.log("🗄️  Database: Connected to Supabase");
  } else {
    console.log("🗄️  Database: ⚠️ Missing credentials. Falling back to local JSON database (.data/database.json)");
  }
  
  if (env.ANTHROPIC_API_KEY) {
    console.log("🧠 LLM Provider: Anthropic Claude (Primary)");
  } else if (env.GEMINI_API_KEY) {
    console.log("🧠 LLM Provider: Google Gemini");
  } else if (env.OPENAI_API_KEY) {
    console.log("🧠 LLM Provider: OpenAI");
  } else {
    console.log("🧠 LLM Provider: ⚠️ No API key. Falling back to Smart Rule-Based Mock Analyzer");
  }
  
  console.log(`🚀 Environment: ${env.NODE_ENV}`);
  console.log(`🔌 MCP Server URL: ${env.MCP_SERVER_URL}`);
  console.log("==============================================\n");
}

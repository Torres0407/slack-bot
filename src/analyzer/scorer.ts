import { GoogleGenAI } from "@google/genai";
import { OpenAI } from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../config/env.js";
import { Mention } from "../database/client.js";

interface ScorerResult {
  score: number;
  rationale: string;
}

function calculateMockScore(keyword: string, mentions: Mention[], healthDetails: string): ScorerResult {
  const content = (mentions.map(m => m.title + " " + m.content).join(" ") + " " + healthDetails).toLowerCase();
  
  let score = 2;
  let reasons: string[] = ["Baseline severity for low-risk monitoring."];

  if (content.includes("fire") || content.includes("explosion") || content.includes("burn")) {
    score = Math.max(score, 9);
    reasons.push("🚨 Critical: Incident involves physical safety or fire hazards.");
  }
  if (content.includes("outage") || content.includes("down") || content.includes("major_outage")) {
    score = Math.max(score, 8);
    reasons.push("🚨 Major Outage: Core services or DNS resolution down.");
  }
  if (content.includes("breach") || content.includes("leak") || content.includes("exposed") || content.includes("security") || content.includes("secret")) {
    score = Math.max(score, 8);
    reasons.push("🚨 Security: Potential credential leak or security compromise.");
  }
  if (content.includes("probe") || content.includes("investigation") || content.includes("legal") || content.includes("sec") || content.includes("exploit")) {
    score = Math.max(score, 7);
    reasons.push("⚖️ Compliance: Active regulatory/legal investigation or exploit alert.");
  }
  if (content.includes("degraded") || content.includes("packet loss") || content.includes("slow")) {
    score = Math.max(score, 5);
    reasons.push("⚠️ Degradation: Service performance latencies degraded.");
  }
  if (content.includes("negative") || mentions.some(m => m.sentiment === "negative")) {
    score = Math.max(score, 4);
    reasons.push("📉 Sentiment: Negative social media mentions detected.");
  }

  const rationale = `[Mock Scorer] Evaluated threat for '${keyword}' based on keywords. Findings: ${reasons.join(" ")}`;
  return { score, rationale };
}

/**
 * Generates threat severity score (1-10) using Anthropic Claude (primary), Gemini, OpenAI, or local heuristics.
 */
export async function generateThreatScore(
  keyword: string, 
  mentions: Mention[], 
  healthDetails: string
): Promise<ScorerResult> {
  
  const prompt = `
  You are the master Threat Scorer for CrisisRadar.
  Analyze the provided risk signal data for "${keyword}" and assign a threat severity score from 1 to 10.
  
  Criteria:
  - Score 9-10 (Critical): Immediate threat to life, safety, severe fire, major compliance leak, or complete outage.
  - Score 7-8 (High): Major system outage, active regulatory probe, exploit vulnerability reported.
  - Score 5-6 (Medium): Service degradation, minor public relations backlash.
  - Score 3-4 (Low): minor bugs, neutral sentiment.
  - Score 1-2 (Informational): Normal operations.

  Input Data:
  - Mentions Logs:
  ${JSON.stringify(mentions.map(m => ({ source: m.source, title: m.title, content: m.content, sentiment: m.sentiment })), null, 2)}
  - Systems Health Status:
  ${healthDetails}

  Respond with a JSON object containing exactly two fields:
  1. "score": a number from 1 to 10.
  2. "rationale": a short paragraph (2-3 sentences) explaining the severity score mapping.
  
  Ensure your response is valid JSON and contains no other text.
  `;

  // 1. Anthropic Claude (Primary)
  if (env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
      const response = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }]
      });

      const text = response.content[0].type === "text" ? response.content[0].text : "";
      const result = JSON.parse(text);
      if (typeof result.score === "number" && typeof result.rationale === "string") {
        return { score: Math.min(10, Math.max(1, result.score)), rationale: result.rationale };
      }
    } catch (error: any) {
      console.error("⚠️ Anthropic Scorer failed, trying Gemini:", error.message);
    }
  }

  // 2. Gemini LLM Mode
  if (env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: { responseMimeType: "application/json" }
      });

      const text = response.text || "";
      const result = JSON.parse(text);
      if (typeof result.score === "number" && typeof result.rationale === "string") {
        return { score: Math.min(10, Math.max(1, result.score)), rationale: result.rationale };
      }
    } catch (error: any) {
      console.error("⚠️ Gemini Scorer failed, trying OpenAI:", error.message);
    }
  }

  // 3. OpenAI LLM Mode
  if (env.OPENAI_API_KEY) {
    try {
      const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      });

      const text = response.choices[0].message.content || "";
      const result = JSON.parse(text);
      if (typeof result.score === "number" && typeof result.rationale === "string") {
        return { score: Math.min(10, Math.max(1, result.score)), rationale: result.rationale };
      }
    } catch (error: any) {
      console.error("⚠️ OpenAI Scorer failed, falling back to heuristic:", error.message);
    }
  }

  return calculateMockScore(keyword, mentions, healthDetails);
}
export default generateThreatScore;

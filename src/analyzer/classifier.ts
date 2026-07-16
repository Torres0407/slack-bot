import { GoogleGenAI } from "@google/genai";
import { OpenAI } from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../config/env.js";
import { Mention } from "../database/client.js";

type IncidentType = "legal" | "technical" | "reputation";

interface ClassifierResult {
  classification: IncidentType;
  confidence: number;
}

function calculateMockClassification(keyword: string, mentions: Mention[], healthDetails: string): ClassifierResult {
  const content = (mentions.map(m => m.title + " " + m.content).join(" ") + " " + healthDetails).toLowerCase();
  
  if (content.includes("outage") || content.includes("down") || content.includes("dns") || content.includes("gateway") || content.includes("sysadmin") || content.includes("error")) {
    return { classification: "technical", confidence: 0.95 };
  }
  
  if (content.includes("probe") || content.includes("investigation") || content.includes("sec") || content.includes("legal") || content.includes("regulatory") || content.includes("law") || content.includes("leak") || content.includes("exploit")) {
    return { classification: "legal", confidence: 0.85 };
  }
  
  return { classification: "reputation", confidence: 0.75 };
}

/**
 * Identifies the incident category (legal, technical, reputation) from risk signals.
 */
export async function classifyIncident(
  keyword: string,
  mentions: Mention[],
  healthDetails: string
): Promise<ClassifierResult> {

  const prompt = `
  You are the master Incident Classifier for CrisisRadar.
  Analyze the provided risk signal data for "${keyword}" and classify the potential incident into exactly one of these categories:
  - "reputation": PR disaster, public backlash, customer sentiment drop.
  - "technical": System outage, software bugs, gateway issues, service latency.
  - "legal": Regulatory probe, lawsuit, security breach, secret leak, compliance failure.

  Input Data:
  - Mentions Logs:
  ${JSON.stringify(mentions.map(m => ({ source: m.source, title: m.title, content: m.content })), null, 2)}
  - Systems Health Status:
  ${healthDetails}

  Respond with a JSON object containing exactly two fields:
  1. "classification": either "reputation", "technical", or "legal".
  2. "confidence": a number between 0.0 and 1.0.
  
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
      if (typeof result.classification === "string" && typeof result.confidence === "number") {
        const c = result.classification.toLowerCase() as IncidentType;
        if (["reputation", "technical", "legal"].includes(c)) {
          return { classification: c, confidence: result.confidence };
        }
      }
    } catch (error: any) {
      console.error("⚠️ Anthropic Classifier failed, trying Gemini:", error.message);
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
      if (typeof result.classification === "string" && typeof result.confidence === "number") {
        const c = result.classification.toLowerCase() as IncidentType;
        if (["reputation", "technical", "legal"].includes(c)) {
          return { classification: c, confidence: result.confidence };
        }
      }
    } catch (error: any) {
      console.error("⚠️ Gemini Classifier failed, trying OpenAI:", error.message);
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
      if (typeof result.classification === "string" && typeof result.confidence === "number") {
        const c = result.classification.toLowerCase() as IncidentType;
        if (["reputation", "technical", "legal"].includes(c)) {
          return { classification: c, confidence: result.confidence };
        }
      }
    } catch (error: any) {
      console.error("⚠️ OpenAI Classifier failed, falling back to heuristic:", error.message);
    }
  }

  return calculateMockClassification(keyword, mentions, healthDetails);
}
export default classifyIncident;

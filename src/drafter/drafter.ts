import { GoogleGenAI } from "@google/genai";
import { OpenAI } from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../config/env.js";
import { getCrisis } from "../database/crises.js";
import { db } from "../database/client.js";
import { DRAFT_TEMPLATES } from "./templates.js";

interface DraftResult {
  tone: "Technical" | "Public" | "Legal";
  content: string;
  templateName: string;
  isMock: boolean;
}

function generateMockDraft(
  tone: "Technical" | "Public" | "Legal",
  name: string,
  summary: string,
  classification: string
): string {
  const template = DRAFT_TEMPLATES[tone];
  let text = template.boilerplate;
  
  text = text.replace(/\[INCIDENT_NAME\]/g, name.toUpperCase());
  text = text.replace(/\[CLASSIFICATION\]/g, classification.toUpperCase());
  text = text.replace(/\[SUMMARY\]/g, summary);
  
  return `⚠️ [DEMO MOCK RESPONSE DRAFT - NO API KEY]\n\n${text}`;
}

/**
 * Generates an incident response draft using Anthropic Claude (primary), Gemini, OpenAI, or local template compilation.
 */
export async function generateIncidentDraft(
  crisisId: string,
  tone: "Technical" | "Public" | "Legal",
  customInstruction?: string
): Promise<DraftResult | null> {
  const crisis = await getCrisis(crisisId);
  if (!crisis) {
    console.error(`❌ Crisis with ID ${crisisId} not found in database.`);
    return null;
  }

  // Fetch team to get entity name
  const teams = await db.getTeams();
  const team = teams.find(t => t.id === crisis.team_id);
  const brandName = team ? team.brand_name : "Our Service";

  const template = DRAFT_TEMPLATES[tone];
  const summary = crisis.summary || `Service alert regarding ${crisis.crisis_type} incident.`;
  
  const prompt = `
  You are the master Incident Response Drafter for CrisisRadar.
  Your task is to draft a response communication regarding the following incident.
  
  Tone Category: ${tone} (${template.name})
  Audience Focus Guidelines: ${template.promptGuidance}
  ${customInstruction ? `Custom User Instruction: "${customInstruction}"` : ""}

  Incident Under Review:
  - Incident Entity: ${brandName}
  - Classification: ${crisis.crisis_type.toUpperCase()}
  - Severity: ${crisis.severity_score}/10
  - Current Summary: ${summary}

  Please write a clear, production-ready message draft based on these guidelines. Do not output JSON or metadata. Respond with the raw message content ready to copy-paste.
  `;

  // 1. Anthropic Claude (Primary)
  if (env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
      const response = await anthropic.messages.create({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 1500,
        messages: [{ role: "user", content: prompt }]
      });

      const text = response.content[0].type === "text" ? response.content[0].text : "";
      if (text) {
        return {
          tone,
          content: text.trim(),
          templateName: template.name,
          isMock: false
        };
      }
    } catch (error: any) {
      console.error("⚠️ Anthropic Drafter failed, trying Gemini:", error.message);
    }
  }

  // 2. Gemini LLM Mode
  if (env.GEMINI_API_KEY) {
    try {
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt
      });

      if (response.text) {
        return {
          tone,
          content: response.text.trim(),
          templateName: template.name,
          isMock: false
        };
      }
    } catch (error: any) {
      console.error("⚠️ Gemini Drafter failed, trying OpenAI:", error.message);
    }
  }

  // 3. OpenAI LLM Mode
  if (env.OPENAI_API_KEY) {
    try {
      const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }]
      });

      if (response.choices[0].message.content) {
        return {
          tone,
          content: response.choices[0].message.content.trim(),
          templateName: template.name,
          isMock: false
        };
      }
    } catch (error: any) {
      console.error("⚠️ OpenAI Drafter failed, falling back to mock template:", error.message);
    }
  }

  // Fallback to Mock Template
  const mockContent = generateMockDraft(tone, brandName, summary, crisis.crisis_type);
  return {
    tone,
    content: mockContent,
    templateName: template.name,
    isMock: true
  };
}
export default generateIncidentDraft;

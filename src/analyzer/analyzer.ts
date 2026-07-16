import { fetchExternalRisk } from "../mcp-server/tools/externalRisk.js";
import { querySystemsHealth } from "../mcp-server/tools/systemsHealth.js";
import { queryKnowledgeBase } from "../mcp-server/tools/knowledgeBase.js";
import { generateThreatScore } from "./scorer.js";
import { classifyIncident } from "./classifier.js";
import { createCrisis } from "../database/crises.js";
import { db, Crisis, Mention } from "../database/client.js";
import { slack } from "../services/slack.js";

export interface AnalysisReport {
  keyword: string;
  mentions: Mention[];
  healthStatus: any;
  score: number;
  rationale: string;
  classification: "reputation" | "technical" | "legal";
  confidence: number;
  playbooks: any[];
  crisisRecord?: Crisis;
  crisisThreshold: number;
}

/**
 * Master orchestrator that coordinates fetching risk data via RTS API & MCP tools,
 * running evaluations, retrieving playbooks, and registering crises in the database.
 */
export async function runCrisisAnalysis(keyword: string, slackTeamId: string = "T_MOCK_WORKSPACE"): Promise<AnalysisReport> {
  console.log(`🔍 Starting CrisisRadar analysis for keyword: "${keyword}"...`);
  
  // 1. Get the configured team configuration from DB
  const team = await db.getTeamBySlackId(slackTeamId);
  const threshold = team ? team.crisis_threshold : 7;
  const teamId = team ? team.id : "team_default_uuid";

  // 2. Natively implement Slack Real-Time Search (RTS) API
  console.log(`📡 Querying Slack RTS API for conversations mentioning "${keyword}"...`);
  const rtsMessages = await slack.searchWorkspaceMessages(keyword);
  const rtsMentions: Mention[] = [];
  
  for (const msg of rtsMessages) {
    const saved = await db.insertMention({
      keyword,
      source: "rts",
      title: `[Slack RTS] Message from @${msg.username} in #${msg.channel}`,
      content: msg.text,
      url: msg.permalink,
      sentiment: "negative" // RTS triggers are typically flagged as risks
    });
    rtsMentions.push(saved);
  }

  // 3. Query CrisisRadar MCP Server tools for external risk alerts (Reddit/News)
  console.log("🛠️ Invoking CrisisRadar MCP Server tool: externalRisk");
  const riskResult = await fetchExternalRisk(keyword);
  
  // 4. Query CrisisRadar MCP Server tool for systems health
  console.log("🛠️ Invoking CrisisRadar MCP Server tool: systemsHealth");
  const healthResult = await querySystemsHealth(keyword);
  
  // Combine all mentions
  const allMentions = [...rtsMentions, ...riskResult.mentions];

  // 5. Score threat severity using LLMs
  const scoreResult = await generateThreatScore(keyword, allMentions, healthResult.details);
  
  // 6. Classify incident type (reputation, technical, legal)
  const classResult = await classifyIncident(keyword, allMentions, healthResult.details);
  
  // 7. Query Playbooks from MCP KnowledgeBase
  console.log("🛠️ Invoking CrisisRadar MCP Server tool: knowledgeBase");
  const kbResult = await queryKnowledgeBase(classResult.classification);

  // 8. Register the crisis in the database
  let summary = `Crisis threat score is ${scoreResult.score}/10 [Classification: ${classResult.classification}]. `;
  if (allMentions.length > 0) {
    summary += `Top signal: "${allMentions[0].title}". `;
  }
  summary += `Systems: ${healthResult.status.toUpperCase()}.`;

  const crisis = await createCrisis({
    team_id: teamId,
    slack_channel_id: "", // Will be filled in when the warroom escalates
    severity_score: scoreResult.score,
    crisis_type: classResult.classification,
    status: "active",
    summary: summary
  });

  return {
    keyword,
    mentions: allMentions,
    healthStatus: healthResult,
    score: scoreResult.score,
    rationale: scoreResult.rationale,
    classification: classResult.classification,
    confidence: classResult.confidence,
    playbooks: kbResult.playbooks,
    crisisRecord: crisis,
    crisisThreshold: threshold
  };
}
export default runCrisisAnalysis;

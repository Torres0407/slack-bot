import { runCrisisAnalysis } from "../analyzer/analyzer.js";
import { escalateIncident } from "../warroom/warroom.js";
import { getCrisisByChannel, getActiveCrises } from "../database/crises.js";
import { generateIncidentDraft } from "../drafter/drafter.js";
import { slack } from "../services/slack.js";
import { db } from "../database/client.js";

/**
 * Main parser and router for textual commands sent to the CrisisRadar bot.
 * Returns true if a command was successfully matched and executed.
 */
export async function handleTextMessage(
  text: string, 
  channelId: string, 
  userId: string
): Promise<boolean> {
  const cleanText = text.trim();
  const lowerText = cleanText.toLowerCase();

  // 1. Command: Monitor [Keyword]
  if (lowerText.startsWith("monitor ") || lowerText === "monitor") {
    let keyword = cleanText.substring(8).trim();
    if (!keyword) {
      await slack.postMessage(channelId, "❌ Please specify a keyword to monitor. Example: `Monitor Tesla` or `Monitor Cloudflare`.");
      return true;
    }

    await slack.postMessage(channelId, `⏳ *Analyzing risk signals for "${keyword}"...*`);
    try {
      const report = await runCrisisAnalysis(keyword);
      
      const scoreEmoji = report.score >= 8 ? "🔴" : report.score >= 5 ? "🟡" : "🟢";
      await slack.postMessage(channelId, `📊 *Risk Analysis Completed for "${keyword}"*\n- Threat Score: ${scoreEmoji} *${report.score}/10*\n- Classification: *${report.classification.toUpperCase()}*\n- Details: _${report.rationale}_`);
      
      await escalateIncident(report, channelId);
    } catch (error: any) {
      console.error("Error running crisis analysis:", error);
      await slack.postMessage(channelId, `❌ An error occurred during analysis: ${error.message}`);
    }
    return true;
  }

  // 2. Command: Status
  if (lowerText === "status" || lowerText === "list active" || lowerText === "crises") {
    const active = await getActiveCrises();
    if (active.length === 0) {
      await slack.postMessage(channelId, "🟢 *All Quiet:* There are currently no active crisis incident war rooms.");
      return true;
    }

    const blocks: any[] = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `🚨 *Active Incident War Rooms (${active.length}):*`
        }
      }
    ];

    const teams = await db.getTeams();

    active.forEach(c => {
      const team = teams.find(t => t.id === c.team_id);
      const brandName = team ? team.brand_name : "Unknown Entity";
      const emoji = c.severity_score >= 8 ? "🔴" : c.severity_score >= 5 ? "🟡" : "🟢";
      const chanLink = c.slack_channel_id ? `<#${c.slack_channel_id}>` : "Pending Channel";
      
      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `• *${brandName.toUpperCase()}* | Severity: ${emoji} *${c.severity_score}/10* | Category: *${c.crisis_type.toUpperCase()}* | Warroom: ${chanLink}\n_Summary: ${c.summary ? c.summary.substring(0, 100) : "N/A"}..._`
        }
      });
    });

    await slack.postMessage(channelId, "Active incident listing", blocks);
    return true;
  }

  // 3. Command: Why score?
  if (lowerText === "why score" || lowerText === "why score?" || lowerText.startsWith("why score ")) {
    const crisis = await getCrisisByChannel(channelId);
    if (!crisis) {
      await slack.postMessage(channelId, "ℹ️ This command can only be used inside an active incident war room channel.");
      return true;
    }

    const teams = await db.getTeams();
    const team = teams.find(t => t.id === crisis.team_id);
    const brandName = team ? team.brand_name : "Entity";

    await slack.postMessage(channelId, `🤖 *Severity Evaluation Rationale for ${brandName.toUpperCase()}:*\n\n> Severity Score: *${crisis.severity_score}/10* [${crisis.crisis_type.toUpperCase()}]\n> Rationale: _${crisis.summary || "No summary details registered."}_\n\nThis threat rating was determined by evaluating real-time Google News/Reddit alerts and systems health indicators (StatusPage) using LLM reasoning models.`);
    return true;
  }

  // 4. Command: Draft [tone]
  if (lowerText.startsWith("draft ") || lowerText === "draft") {
    const crisis = await getCrisisByChannel(channelId);
    if (!crisis) {
      await slack.postMessage(channelId, "ℹ️ This command can only be used inside an active incident war room channel.");
      return true;
    }

    let toneInput = cleanText.substring(5).trim().toLowerCase();
    let tone: "Technical" | "Public" | "Legal" = "Public";
    
    if (toneInput.includes("tech")) tone = "Technical";
    else if (toneInput.includes("legal") || toneInput.includes("law")) tone = "Legal";
    else if (toneInput.includes("pub") || toneInput.includes("pr")) tone = "Public";
    else {
      await slack.postMessage(channelId, "💡 Tone not specified. Defaulting to *Public* response draft. (Available: `Technical`, `Public`, `Legal`)");
    }

    await slack.postMessage(channelId, `⏳ *Generating ${tone} communication draft using templates...*`);
    const draft = await generateIncidentDraft(crisis.id, tone);
    
    if (draft) {
      await slack.postMessage(channelId, `📝 *CrisisRadar Generated Response Draft (${tone})*:\n\`\`\`\n${draft.content}\n\`\`\``);
    } else {
      await slack.postMessage(channelId, "❌ Failed to generate response draft.");
    }
    return true;
  }

  // 5. Command: Help
  if (lowerText === "help" || lowerText === "?" || lowerText.includes("hello") || lowerText.includes("hi ")) {
    const helpBlocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "👋 *Hello! I am CrisisRadar, your Incident Response & Escalation Bot.*"
        }
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*Available Commands:*\n" +
            "• \`Monitor [keyword]\` — Crawl external mentions/status and trigger warroom if threat score is high (e.g. \`Monitor Tesla\`)\n" +
            "• \`Status\` — List all active crises and links to their warroom channels.\n" +
            "• \`Why score?\` — Explain why this threat score was assigned (Run within a war room channel).\n" +
            "• \`Draft [Technical|Public|Legal]\` — Create response communications draft (Run within a war room channel).\n" +
            "• \`Help\` — Show this usage guide."
        }
      }
    ];
    await slack.postMessage(channelId, "CrisisRadar help documentation", helpBlocks);
    return true;
  }

  return false;
}

import { slack } from "../services/slack.js";
import { AnalysisReport } from "../analyzer/analyzer.js";

/**
 * Generates Slack Block Kit payload representing the current situation report.
 */
export function compileSituationReportBlocks(report: AnalysisReport): any[] {
  const scoreEmoji = report.score >= 8 ? "🔴" : report.score >= 5 ? "🟡" : "🟢";
  
  const blocks: any[] = [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: `🚨 Crisis Situation Report: ${report.keyword.toUpperCase()}`,
        emoji: true
      }
    },
    {
      type: "section",
      fields: [
        {
          type: "mrkdwn",
          text: `*Status:*\n*${report.crisisRecord?.status.toUpperCase() || "ACTIVE"}* ⚠️`
        },
        {
          type: "mrkdwn",
          text: `*Incident ID:*\n\`${report.crisisRecord?.id || "N/A"}\``
        },
        {
          type: "mrkdwn",
          text: `*Threat Severity:*\n${scoreEmoji} *${report.score}/10*`
        },
        {
          type: "mrkdwn",
          text: `*Category:*\n📁 *${report.classification.toUpperCase()}* (${Math.round(report.confidence * 100)}% conf)`
        }
      ]
    },
    {
      type: "divider"
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Incident Summary:*\n${report.rationale}`
      }
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*System Health Status Check:*\n${report.healthStatus.details}`
      }
    },
    {
      type: "divider"
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*🔍 Latest Mentions & Risk Signals (RTS & MCP):*`
      }
    }
  ];

  if (report.mentions && report.mentions.length > 0) {
    report.mentions.slice(0, 3).forEach(m => {
      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `• *[${m.source.toUpperCase()}]* <${m.url}|${m.title}>\n_${m.content.substring(0, 150)}..._`
        }
      });
    });
  } else {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: "_No direct risk signals in database mentions._"
      }
    });
  }

  blocks.push({
    type: "divider"
  });

  blocks.push({
    type: "section",
    text: {
      type: "mrkdwn",
      text: `*📚 Reference Incident Playbooks:*`
    }
  });

  if (report.playbooks && report.playbooks.length > 0) {
    report.playbooks.forEach(p => {
      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `📕 *<${p.url}|${p.title}>* (${p.source.toUpperCase()})\n_${p.content}_`
        }
      });
    });
  } else {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: "_No standard runbook playbooks matching classification._"
      }
    });
  }

  blocks.push({
    type: "divider"
  });

  // Action Buttons
  blocks.push({
    type: "actions",
    block_id: "crisis_actions",
    elements: [
      {
        type: "button",
        text: {
          type: "plain_text",
          text: "✅ Acknowledge Incident",
          emoji: true
        },
        action_id: "ack_incident",
        value: report.crisisRecord?.id || "",
        style: "primary"
      },
      {
        type: "button",
        text: {
          type: "plain_text",
          text: "📝 Draft Responses",
          emoji: true
        },
        action_id: "draft_responses",
        value: report.crisisRecord?.id || ""
      },
      {
        type: "button",
        text: {
          type: "plain_text",
          text: "🛑 Resolve Incident",
          emoji: true
        },
        action_id: "resolve_incident",
        value: report.crisisRecord?.id || "",
        style: "danger"
      }
    ]
  });

  return blocks;
}

/**
 * Compiles and posts the initial situation report to a channel, and pins it.
 */
export async function postInitialSituationReport(
  channelId: string, 
  report: AnalysisReport
): Promise<string> {
  const blocks = compileSituationReportBlocks(report);
  const result = await slack.postMessage(channelId, `Crisis Situation Report for ${report.keyword.toUpperCase()}`, blocks);
  
  if (result.ok && result.ts) {
    await slack.pinMessage(channelId, result.ts);
    
    let markdownContent = `# Crisis Situation Report: ${report.keyword.toUpperCase()}\n\n`;
    markdownContent += `* **Status:** ${report.crisisRecord?.status.toUpperCase() || "ACTIVE"}\n`;
    markdownContent += `* **Threat Severity:** ${report.score}/10\n`;
    markdownContent += `* **Classification:** ${report.classification.toUpperCase()}\n\n`;
    markdownContent += `## Incident Summary\n${report.rationale}\n\n`;
    markdownContent += `## Playbooks\n`;
    report.playbooks.forEach(p => {
      markdownContent += `* **[${p.source.toUpperCase()}] ${p.title}**: ${p.content}\n`;
    });
    
    await slack.updateCanvas(channelId, `SitRep: ${report.keyword}`, markdownContent);
    return result.ts;
  }
  return "";
}

/**
 * Updates an existing situation report message.
 */
export async function updateSituationReport(
  channelId: string,
  timestamp: string,
  report: AnalysisReport
): Promise<boolean> {
  const blocks = compileSituationReportBlocks(report);
  return slack.updateMessage(channelId, timestamp, `Situation Report for ${report.keyword.toUpperCase()}`, blocks);
}

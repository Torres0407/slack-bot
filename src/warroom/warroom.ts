import { createIncidentChannel } from "./channel.js";
import { tagCrossFunctionalTeams } from "./tagger.js";
import { postInitialSituationReport } from "./situation.js";
import { updateCrisis } from "../database/crises.js";
import { AnalysisReport } from "../analyzer/analyzer.js";
import { slack } from "../services/slack.js";

interface EscalationResult {
  escalated: boolean;
  channelId?: string;
  channelName?: string;
  message?: string;
}

/**
 * Orchestrates the escalation flow and coordinates incident room activities.
 * If severity is >= team threshold, creates the War Room, alerts teams, and posts sitrep.
 */
export async function escalateIncident(
  report: AnalysisReport,
  originalChannelId?: string
): Promise<EscalationResult> {
  const { score, keyword, classification, crisisRecord, crisisThreshold } = report;

  if (score < crisisThreshold) {
    console.log(`ℹ️ Threat severity score (${score}) is below team escalation threshold (${crisisThreshold}). No warroom created.`);
    return {
      escalated: false,
      message: `Threat severity score (${score}/10) is below the team escalation threshold (${crisisThreshold}/10). Monitoring continues.`
    };
  }

  console.log(`🚨 Threat severity score (${score}/10) meets or exceeds database team threshold (${crisisThreshold}/10). ESCALATING INCIDENT!`);

  // 1. Create the channel
  const chanResult = await createIncidentChannel(keyword);
  if (!chanResult.ok || !chanResult.channelId) {
    console.error("❌ Failed to create Slack channel for incident.");
    return {
      escalated: false,
      message: `Threat score is high (${score}/10) but failed to create a dedicated incident channel.`
    };
  }

  const { channelId, channelName } = chanResult;

  // 2. Update database crisis record with Slack channel ID
  if (crisisRecord?.id) {
    await updateCrisis(crisisRecord.id, { slack_channel_id: channelId });
    report.crisisRecord!.slack_channel_id = channelId;
  }

  // 3. Post and pin the initial Situation Report
  await postInitialSituationReport(channelId, report);
  
  // 4. Tag cross-functional representatives and invite stakeholders
  await tagCrossFunctionalTeams(channelId, classification);

  // 5. Alert the original channel about the escalation and guide them to the war room
  if (originalChannelId) {
    const alertText = `🚨 *CRITICAL THREAT DETECTED (Score ${score}/10)* 🚨\n\nIncident involving *${keyword.toUpperCase()}* has been escalated.\n👉 Dedicated War Room created: <#${channelId}>\n\n_All key stakeholders have been notified._`;
    await slack.postMessage(originalChannelId, alertText, [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `🚨 *CRITICAL THREAT DETECTED (Score ${score}/10)* 🚨\n\nIncident involving *${keyword.toUpperCase()}* has been escalated.`
        }
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `👉 *Dedicated War Room:* <#${channelId}>`
        }
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `📁 Classification: *${classification.toUpperCase()}* | 🛡️ Live Situation Report pinned in <#${channelId}>`
          }
        ]
      }
    ]);
  }

  return {
    escalated: true,
    channelId,
    channelName,
    message: `Escalated incident to war room <#${channelId}>.`
  };
}

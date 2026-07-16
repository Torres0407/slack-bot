import { App } from "@slack/bolt";
import { handleTextMessage } from "./messages.js";
import { updateCrisis, getCrisis, getCrisisByChannel } from "../database/crises.js";
import { fetchExternalRisk } from "../mcp-server/tools/externalRisk.js";
import { querySystemsHealth } from "../mcp-server/tools/systemsHealth.js";
import { queryKnowledgeBase } from "../mcp-server/tools/knowledgeBase.js";
import { compileSituationReportBlocks } from "../warroom/situation.js";
import { generateIncidentDraft } from "../drafter/drafter.js";
import { slack } from "../services/slack.js";
import { AnalysisReport } from "../analyzer/analyzer.js";
import { db } from "../database/client.js";

/**
 * Registers all Slack event, command, and interaction listeners.
 */
export function registerEventHandlers(app: App) {
  
  app.event("app_mention", async ({ event, say }) => {
    try {
      const text = (event.text || "").replace(/<@U[A-Z0-9]+>/g, "").trim();
      const channelId = event.channel;
      const user = event.user || "";
      
      console.log(`🤖 Bot mentioned in channel ${channelId} by user ${user}: "${text}"`);
      
      const handled = await handleTextMessage(text, channelId, user);
      if (!handled) {
        await say("❓ I didn't recognize that command. Type `help` to see what I can do.");
      }
    } catch (error) {
      console.error("Error in app_mention event handler:", error);
    }
  });

  app.event("message", async ({ event, say }) => {
    if (event.type === "message" && !("bot_id" in event) && "text" in event && "channel_type" in event && event.channel_type === "im") {
      try {
        const text = event.text || "";
        const channelId = event.channel;
        const user = event.user || "";
        
        console.log(`💬 Direct Message received in DM channel ${channelId}: "${text}"`);
        await handleTextMessage(text, channelId, user);
      } catch (error) {
        console.error("Error in message event handler:", error);
      }
    }
  });

  // Action: Acknowledge Incident
  app.action("ack_incident", async ({ body, ack, action }) => {
    await ack();
    try {
      const act = action as any;
      const crisisId = act.value;
      const channelId = body.channel?.id || "";
      const userMention = `<@${body.user.id}>`;

      console.log(`👆 Action 'ack_incident' clicked for crisis: ${crisisId}`);
      
      const updated = await updateCrisis(crisisId, { status: "monitoring" });
      if (updated) {
        await slack.postMessage(channelId, `✅ *Incident Acknowledged:* ${userMention} has marked this incident as *Monitoring / Investigating*.`);
        
        const teams = await db.getTeams();
        const team = teams.find(t => t.id === updated.team_id);
        const brandName = team ? team.brand_name : "Crisis";
        
        await refreshSitRepMessage(channelId, brandName, body as any);
      }
    } catch (error) {
      console.error("Error handling ack_incident action:", error);
    }
  });

  // Action: Resolve Incident
  app.action("resolve_incident", async ({ body, ack, action }) => {
    await ack();
    try {
      const act = action as any;
      const crisisId = act.value;
      const channelId = body.channel?.id || "";
      const userMention = `<@${body.user.id}>`;

      console.log(`👆 Action 'resolve_incident' clicked for crisis: ${crisisId}`);
      
      const updated = await updateCrisis(crisisId, { status: "resolved" });
      if (updated) {
        await slack.postMessage(channelId, `🛑 *Incident Resolved:* ${userMention} has marked this incident as *Resolved*. Closing active monitoring warroom.`);
        
        const teams = await db.getTeams();
        const team = teams.find(t => t.id === updated.team_id);
        const brandName = team ? team.brand_name : "Crisis";

        await refreshSitRepMessage(channelId, brandName, body as any);
      }
    } catch (error) {
      console.error("Error handling resolve_incident action:", error);
    }
  });

  // Action: Draft Responses Option Screen
  app.action("draft_responses", async ({ body, ack, action }) => {
    await ack();
    try {
      const act = action as any;
      const crisisId = act.value;
      const channelId = body.channel?.id || "";

      console.log(`👆 Action 'draft_responses' requested for crisis: ${crisisId}`);

      await slack.postMessage(channelId, "Which target audience response draft would you like to generate?", [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "📝 *Select Target Audience Response Draft:* \nChoose a tone below to generate a pre-drafted incident response."
          }
        },
        {
          type: "actions",
          block_id: "draft_actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "⚙️ Technical Draft",
                emoji: true
              },
              action_id: "generate_tech_draft",
              value: crisisId
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "📣 Public PR Draft",
                emoji: true
              },
              action_id: "generate_public_draft",
              value: crisisId
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "⚖️ Legal Council Draft",
                emoji: true
              },
              action_id: "generate_legal_draft",
              value: crisisId
            }
          ]
        }
      ]);
    } catch (error) {
      console.error("Error handling draft_responses option screen:", error);
    }
  });

  const registerDraftAction = (actionId: string, tone: "Technical" | "Public" | "Legal") => {
    app.action(actionId, async ({ body, ack, action }) => {
      await ack();
      try {
        const act = action as any;
        const crisisId = act.value;
        const channelId = body.channel?.id || "";

        console.log(`👆 Sub-Action '${actionId}' clicked for crisis ${crisisId}`);
        
        await slack.postMessage(channelId, `⏳ *Generating ${tone} draft...*`);
        const draft = await generateIncidentDraft(crisisId, tone);
        
        if (draft) {
          await slack.postMessage(channelId, `📝 *CrisisRadar Generated Response Draft (${tone})*:\n\`\`\`\n${draft.content}\n\`\`\``);
        } else {
          await slack.postMessage(channelId, "❌ Failed to generate response draft.");
        }
      } catch (error) {
        console.error(`Error in draft action handler ${actionId}:`, error);
      }
    });
  };

  registerDraftAction("generate_tech_draft", "Technical");
  registerDraftAction("generate_public_draft", "Public");
  registerDraftAction("generate_legal_draft", "Legal");
}

async function refreshSitRepMessage(channelId: string, keyword: string, containerBody: any) {
  const container = containerBody?.container;
  const ts = container?.message_ts;
  if (!ts) return;

  try {
    const crisis = await getCrisisByChannel(channelId);
    if (!crisis) return;

    const risk = await fetchExternalRisk(keyword);
    const health = await querySystemsHealth(keyword);
    const kb = await queryKnowledgeBase(crisis.crisis_type);

    const report: AnalysisReport = {
      keyword,
      mentions: risk.mentions,
      healthStatus: health,
      score: crisis.severity_score,
      rationale: crisis.summary || "Re-evaluation rationale.",
      classification: crisis.crisis_type,
      confidence: 0.9,
      playbooks: kb.playbooks,
      crisisRecord: crisis,
      crisisThreshold: 7
    };

    const blocks = compileSituationReportBlocks(report);
    await slack.updateMessage(channelId, ts, `Situation Report for ${keyword.toUpperCase()}`, blocks);
  } catch (err) {
    console.error("Failed to refresh situation report blocks:", err);
  }
}

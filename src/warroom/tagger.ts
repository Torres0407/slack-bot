import { slack } from "../services/slack.js";

const TEAM_CONTACTS = {
  reputation: {
    name: "Communications & PR Escalation Team",
    users: ["U_PR_LEAD_1", "U_COMMS_DIR"],
    mentionString: "<@U_PR_LEAD_1> (PR Director) and <@U_COMMS_DIR> (Comms Specialist)"
  },
  technical: {
    name: "Engineering & SRE On-Call",
    users: ["U_SRE_ONCALL", "U_ENG_LEAD_2"],
    mentionString: "<@U_SRE_ONCALL> (On-Call SRE) and <@U_ENG_LEAD_2> (VP of Engineering)"
  },
  legal: {
    name: "Regulatory & Compliance Council",
    users: ["U_GENERAL_COUNSEL", "U_DPO_OFFICER"],
    mentionString: "<@U_GENERAL_COUNSEL> (General Counsel) and <@U_DPO_OFFICER> (Data Protection Officer)"
  }
};

/**
 * Dynamically tags and invites specific cross-functional teams depending on classification.
 */
export async function tagCrossFunctionalTeams(
  channelId: string, 
  classification: "reputation" | "technical" | "legal"
): Promise<{ success: boolean; contactTeam: string }> {
  const contact = TEAM_CONTACTS[classification];
  
  console.log(`🏷️ Tagging cross-functional team [${classification}] in channel ${channelId}...`);

  const messageText = `🚨 *Escalation Notification:* Incident classified as *${classification.toUpperCase()}*. Paging the *${contact.name}*:\nCC: ${contact.mentionString}.\n\n_Please review the Situation Report pinned above and acknowledge this incident._`;
  
  const postResult = await slack.postMessage(channelId, messageText, [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `🚨 *Escalation Notification:* Incident classified as *${classification.toUpperCase()}*.\n\nPaging *${contact.name}*:\n👉 ${contact.mentionString}`
      }
    },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: "💬 _Please review the Situation Report pinned above, check active playbooks, and coordinate next actions here._"
        }
      ]
    }
  ]);

  const inviteList = contact.users.filter(u => !u.startsWith("U_"));
  if (inviteList.length > 0) {
    await slack.inviteUsers(channelId, inviteList);
  }

  return {
    success: postResult.ok,
    contactTeam: contact.name
  };
}

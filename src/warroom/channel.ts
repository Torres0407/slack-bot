import { slack } from "../services/slack.js";

/**
 * Creates a dedicated Slack channel for incident resolution.
 */
export async function createIncidentChannel(keyword: string): Promise<{ ok: boolean; channelId: string; channelName: string }> {
  console.log(`📡 Creating incident channel for: ${keyword}...`);
  return slack.createChannel(keyword);
}

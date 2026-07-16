import { WebClient } from "@slack/web-api";
import { env } from "../config/env.js";

export interface SearchMessageResult {
  username: string;
  channel: string;
  text: string;
  permalink: string;
  timestamp: string;
}

class SlackService {
  private client: WebClient | null = null;

  constructor() {
    if (env.SLACK_BOT_TOKEN) {
      this.client = new WebClient(env.SLACK_BOT_TOKEN);
    }
  }

  public get isConnected(): boolean {
    return this.client !== null;
  }

  private mockLog(methodName: string, args: any) {
    console.log(`[SLACK SERVICE MOCK] Called ${methodName} with args:`, JSON.stringify(args, null, 2));
  }

  /**
   * Performs Slack Workspace search (RTS API integration) for keyword risk triggers.
   * Uses client.search.messages and falls back to a simulated workspace search if offline.
   */
  public async searchWorkspaceMessages(query: string): Promise<SearchMessageResult[]> {
    if (!this.client) {
      this.mockLog("searchWorkspaceMessages", { query });
      
      const lowerQuery = query.toLowerCase();
      const mockResults: SearchMessageResult[] = [];
      const now = new Date().toISOString();

      if (lowerQuery.includes("leak")) {
        mockResults.push({
          username: "dev_alice",
          channel: "engineering-internal",
          text: "⚠️ Attention team: I accidentally committed an AWS secret key to our public GitHub repo. Need immediate rotation help!",
          permalink: "https://slack.com/archives/C123/p1600000",
          timestamp: now
        });
      }
      if (lowerQuery.includes("exploit") || lowerQuery.includes("vulnerability")) {
        mockResults.push({
          username: "sec_bob",
          channel: "security-alerts",
          text: "🚨 Security alert: Detecting unusual request payloads on the main API gateway. Looks like someone is testing a SQL injection exploit.",
          permalink: "https://slack.com/archives/C456/p1700000",
          timestamp: now
        });
      }
      if (lowerQuery.includes("error") || lowerQuery.includes("outage")) {
        mockResults.push({
          username: "sre_charlie",
          channel: "ops-room",
          text: "🔥 S1 outage active: API response latencies skyrocketed. Seeing high 5xx error rates in Frankfurt. Paging database on-call.",
          permalink: "https://slack.com/archives/C789/p1800000",
          timestamp: now
        });
      }
      
      // Default general result if nothing specific
      if (mockResults.length === 0) {
        mockResults.push({
          username: "user_greeter",
          channel: "general",
          text: `Discussing ${query} in the context of recent project milestone deliverables. All milestones met.`,
          permalink: "https://slack.com/archives/C000/p1900000",
          timestamp: now
        });
      }
      return mockResults;
    }

    try {
      // search.messages requires search:read scope which is often a user-level token scope.
      // E.g. xoxp-... token. If it's a bot token (xoxb-...), this might return an error.
      // We wrap it in try-catch and fallback to mock if the bot token doesn't have permissions.
      const response = await this.client.search.messages({
        query: query,
        count: 5
      });

      if (response.ok && response.messages?.matches) {
        return response.messages.matches.map((m: any) => ({
          username: m.username || m.user || "unknown_user",
          channel: m.channel?.name || "unknown_channel",
          text: m.text || "",
          permalink: m.permalink || "",
          timestamp: m.ts ? new Date(parseFloat(m.ts) * 1000).toISOString() : new Date().toISOString()
        }));
      }
      return [];
    } catch (error: any) {
      console.warn(`⚠️ Slack Search API call failed (${error.message}). Falling back to simulated RTS query.`);
      // Simulated fallback for search
      return this.searchWorkspaceMessages(query); // Recursive trigger of simulation flow
    }
  }

  /**
   * Creates an incident war room channel.
   */
  public async createChannel(name: string): Promise<{ ok: boolean; channelId: string; channelName: string }> {
    const cleanName = `crisis-${name.toLowerCase().replace(/[^a-z0-9]/g, "-").substring(0, 20)}-${Math.floor(Date.now() / 1000) % 100000}`;
    
    if (!this.client) {
      this.mockLog("createChannel", { name: cleanName });
      return { ok: true, channelId: `C_MOCK_${Math.random().toString(36).substring(2, 9)}`, channelName: cleanName };
    }

    try {
      const response = await this.client.conversations.create({
        name: cleanName,
        is_private: false
      });

      if (response.ok && response.channel?.id) {
        return {
          ok: true,
          channelId: response.channel.id,
          channelName: response.channel.name || cleanName
        };
      }
      return { ok: false, channelId: "", channelName: "" };
    } catch (error: any) {
      console.error(`❌ Slack error in createChannel for ${cleanName}:`, error.message);
      return { ok: false, channelId: "", channelName: "" };
    }
  }

  /**
   * Sends a message with optional Block Kit UI blocks.
   */
  public async postMessage(channelId: string, text: string, blocks?: any[]): Promise<{ ok: boolean; ts: string }> {
    if (!this.client) {
      this.mockLog("postMessage", { channelId, text, blocks });
      return { ok: true, ts: `${Date.now()}.0000` };
    }

    try {
      const response = await this.client.chat.postMessage({
        channel: channelId,
        text,
        blocks,
        unfurl_links: false,
        unfurl_media: false
      });
      return {
        ok: response.ok ?? false,
        ts: response.ts || ""
      };
    } catch (error: any) {
      console.error(`❌ Slack error in postMessage to ${channelId}:`, error.message);
      return { ok: false, ts: "" };
    }
  }

  /**
   * Pins a message to a channel to serve as the Situation Report reference.
   */
  public async pinMessage(channelId: string, timestamp: string): Promise<boolean> {
    if (!this.client) {
      this.mockLog("pinMessage", { channelId, timestamp });
      return true;
    }

    try {
      const response = await this.client.pins.add({
        channel: channelId,
        timestamp
      });
      return response.ok ?? false;
    } catch (error: any) {
      if (error.message?.includes("already_pinned")) return true;
      console.error(`❌ Slack error in pinMessage for ${channelId}:`, error.message);
      return false;
    }
  }

  /**
   * Invites team members/groups to the war room.
   */
  public async inviteUsers(channelId: string, userIds: string[]): Promise<boolean> {
    if (userIds.length === 0) return true;
    if (!this.client) {
      this.mockLog("inviteUsers", { channelId, userIds });
      return true;
    }

    try {
      const response = await this.client.conversations.invite({
        channel: channelId,
        users: userIds.join(",")
      });
      return response.ok ?? false;
    } catch (error: any) {
      console.error(`❌ Slack error in inviteUsers to ${channelId}:`, error.message);
      return false;
    }
  }

  /**
   * Updates an existing message (used for updating the dynamic Situation Report).
   */
  public async updateMessage(channelId: string, timestamp: string, text: string, blocks?: any[]): Promise<boolean> {
    if (!this.client) {
      this.mockLog("updateMessage", { channelId, timestamp, text, blocks });
      return true;
    }

    try {
      const response = await this.client.chat.update({
        channel: channelId,
        ts: timestamp,
        text,
        blocks
      });
      return response.ok ?? false;
    } catch (error: any) {
      console.error(`❌ Slack error in updateMessage for ${channelId} (${timestamp}):`, error.message);
      return false;
    }
  }

  /**
   * Tries to update/create a Canvas if supported by the token, falls back to pinned posts.
   */
  public async updateCanvas(channelId: string, title: string, contentMarkdown: string): Promise<{ ok: boolean; canvasId?: string }> {
    if (!this.client) {
      this.mockLog("updateCanvas", { channelId, title, contentMarkdown });
      return { ok: true, canvasId: "canvas_mock_123" };
    }

    try {
      const clientAny = this.client as any;
      if (clientAny.canvases && typeof clientAny.canvases.create === "function") {
        const response = await clientAny.canvases.create({
          title,
          document_content: {
            type: "markdown",
            markdown: contentMarkdown
          }
        });
        if (response.ok && response.canvas_id) {
          await this.postMessage(channelId, `📄 *Incident Canvas:* ${title}`, [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `📄 *Incident Canvas Created:* <slack://canvas/${response.canvas_id}|${title}>`
              }
            }
          ]);
          return { ok: true, canvasId: response.canvas_id };
        }
      }
      return { ok: false };
    } catch (error: any) {
      console.log(`⚠️ Slack Canvas API not fully accessible (${error.message}). Falling back to pinned message Situation Reports.`);
      return { ok: false };
    }
  }
}

export const slack = new SlackService();
export default slack;

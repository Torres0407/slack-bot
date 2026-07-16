import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { fetchExternalRisk } from "./tools/externalRisk.js";
import { querySystemsHealth } from "./tools/systemsHealth.js";
import { queryKnowledgeBase } from "./tools/knowledgeBase.js";

// Initialize the MCP server
const server = new McpServer({
  name: "crisisradar-mcp-server",
  version: "1.0.0"
});

// Register the externalRisk tool
server.tool(
  "externalRisk",
  "Fetches mentions and sentiment from Reddit and Google News regarding a keyword.",
  { keyword: z.string().describe("The company or product keyword to monitor (e.g. Tesla, Cloudflare)") },
  async ({ keyword }) => {
    try {
      const result = await fetchExternalRisk(keyword);
      return {
        content: [{
          type: "text",
          text: JSON.stringify(result, null, 2)
        }]
      };
    } catch (error: any) {
      return {
        content: [{
          type: "text",
          text: `Error in externalRisk tool: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Register the systemsHealth tool
server.tool(
  "systemsHealth",
  "Queries StatusPage or GitHub issues for engineering service health status.",
  { service: z.string().describe("The service or system name to check (e.g. Tesla, Cloudflare, database)") },
  async ({ service }) => {
    try {
      const result = await querySystemsHealth(service);
      return {
        content: [{
          type: "text",
          text: JSON.stringify(result, null, 2)
        }]
      };
    } catch (error: any) {
      return {
        content: [{
          type: "text",
          text: `Error in systemsHealth tool: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Register the knowledgeBase tool
server.tool(
  "knowledgeBase",
  "Queries internal Notion/Jira/Confluence playbooks for response checklists and guidelines.",
  { topic: z.string().describe("The incident topic or department (e.g. PR, Tech, Legal)") },
  async ({ topic }) => {
    try {
      const result = await queryKnowledgeBase(topic);
      return {
        content: [{
          type: "text",
          text: JSON.stringify(result, null, 2)
        }]
      };
    } catch (error: any) {
      return {
        content: [{
          type: "text",
          text: `Error in knowledgeBase tool: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// Main runner for MCP Server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("🚀 CrisisRadar MCP Server running on STDIO transport.");
}

main().catch((error) => {
  console.error("❌ Fatal error starting MCP server:", error);
  process.exit(1);
});

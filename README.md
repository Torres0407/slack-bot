# CrisisRadar 🛡️ — Slack Incident Management Agent

CrisisRadar is a conversational, judge-optimized crisis management agent designed for the **Slack Agent Builder Challenge (New Slack Agent Track)**. 

It crawls external risk metrics, queries system health and logs, analyses threats with Gemini or OpenAI LLMs, automatically provisions Slack crisis channels, invites stakeholders, updates dynamically pinned Situation Reports, and generates multi-tonal response drafts for PR, Engineering, and Legal teams.

---

## 🏗️ Architecture Blueprint

CrisisRadar is structured as a modular TypeScript/Node.js application:

*   **`src/agents/`**: Slack Bolt Socket Mode server. Manages route handlers, message parses, and Block Kit interactive button actions. Features a **Local CLI simulation mode** if Slack tokens are omitted.
*   **`src/mcp-server/`**: Standalone Model Context Protocol (MCP) server exposing three tools (`externalRisk`, `systemsHealth`, and `knowledgeBase`) to allow external LLM clients to fetch live incident context.
*   **`src/analyzer/`**: Master coordinator that scores threats (1-10) and classifies incidents (`PR`, `Tech`, `Legal`) using Gemini/OpenAI or deterministic rule-based algorithms.
*   **`src/warroom/`**: Generates and scales war rooms (creating public channels, dynamic team tagging, publishing situation dashboards, and optional canvas setups).
*   **`src/drafter/`**: Auto-composes targeted response scripts for internal SRE teams, public press releases, or legal disclosures.
*   **`src/database/`**: Supplying multi-tenant persistence. Integrates with **Supabase**, with a seamless fallback to a **local JSON database** (`.data/database.json`) for effortless out-of-the-box evaluation.

---

## ⚡ Quickstart

### 1. Installation

Install Node.js (version 18 or above) and restore dependencies:

```bash
npm install
```

### 2. Configuration (`.env`)

Copy the env template and customize settings:

```bash
cp .env.example .env
```

If you don't configure any variables, CrisisRadar will automatically boot in **Local CLI Simulation Mode** using the **local JSON database** and **intelligent heuristic models**, allowing you to test everything in the terminal without API keys!

To connect it to live services, provide:
*   `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`, and `SLACK_SIGNING_SECRET` (with Socket Mode and Event Subscriptions enabled).
*   `GEMINI_API_KEY` (to enable Gemini 2.5 threat reasoning) or `OPENAI_API_KEY`.
*   `SUPABASE_URL` and `SUPABASE_KEY` (to write records to a Supabase database).

---

## 🚀 Running the Services

### Start the Slack Bot Agent (or CLI Simulator)

Run the agent in development reload mode:

```bash
npm run dev
```

If running in **CLI Simulation Mode**, you will see a command prompt:
```
[CrisisRadar - C_MOCK_LOBBY] > 
```

### Run the Standalone MCP Server

To expose CrisisRadar's diagnostic tools as an MCP endpoint over STDIO:

```bash
npm run mcp
```

This server registers:
*   `externalRisk(keyword)`: Scans Reddit/News and records mentions in database.
*   `systemsHealth(service)`: Performs status page checks.
*   `knowledgeBase(topic)`: Retrieves Notion/Jira checklist guidelines.

---

## 💬 Test Commands

Type the following in the Slack chat (if connected) or in the Local CLI terminal:

1.  **Monitor Keyword**: Type `Monitor Tesla` or `Monitor Cloudflare`.
    *   This queries external risk triggers and StatusPages.
    *   Since both "Tesla" and "Cloudflare" return negative metrics, they will compute a threat level $\ge 7$, triggering an automated War Room creation.
2.  **Incident Listing**: Type `Status` to view a directory of active escalated incidents.
3.  **Enter War Room (CLI Mode)**: If in the terminal, type `enter [keyword]` (e.g. `enter tesla`) to enter the simulated incident channel.
4.  **Evaluate Score**: Inside an incident channel, type `Why score?` to get a breakdown of the threat rating.
5.  **Draft Comms**: Inside an incident channel, type `Draft Technical` or `Draft Public` or `Draft Legal` to generate response scripts.
6.  **Interactive Buttons**: Inside Slack, you can click **Acknowledge Incident** (updates status to Investigating and updates the pinned report) or **Resolve Incident** (closes the crisis).
7.  **Exit War Room (CLI Mode)**: Type `leave` to return to the main channel.

---

## 🛡️ License

Apache 2.0. Built for the Slack Agent Builder Challenge (New Slack Agent Track).
# slack-bot

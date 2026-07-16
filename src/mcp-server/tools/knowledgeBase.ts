interface RunbookDoc {
  title: string;
  source: "notion" | "jira" | "confluence";
  content: string;
  url: string;
}

interface KnowledgeBaseResult {
  topic: string;
  playbooks: RunbookDoc[];
  summary: string;
}

/**
 * Queries internal knowledge base (Notion, Jira, Confluence) for crisis playbooks.
 */
export async function queryKnowledgeBase(topic: string): Promise<KnowledgeBaseResult> {
  const cleanTopic = topic.trim();
  const lowerTopic = cleanTopic.toLowerCase();
  
  const allDocs: RunbookDoc[] = [
    {
      title: "PR & Communications Crisis Playbook v4",
      source: "confluence",
      content: "For immediate press queries: 1. Acknowledge the issue within 30 minutes. 2. Draft public statements using the approved Neutral tone. 3. Direct all press inquiries to the PR Lead. Do not release technical details until approved by Legal.",
      url: "https://confluence.company.com/wiki/spaces/PR/pages/crisis-playbook"
    },
    {
      title: "SRE Major Incident Escalation Runbook",
      source: "notion",
      content: "S1/S2 Outages: 1. Spin up a dedicated Slack war room channel. 2. Page the On-Call SRE. 3. Tag @oncall-eng and @sre-alerts. 4. Post hourly updates to statuspage.io. If data integrity is compromised, immediately notify the Security Compliance Officer.",
      url: "https://notion.so/company/engineering/sre-major-incident-escalation"
    },
    {
      title: "SEC & Regulatory Disclosures Checklist",
      source: "jira",
      content: "Incident-related material risk assessments must be completed within 4 days. If the breach exposes PII or financial accounts, legal must file a Form 8-K. Contact General Counsel immediately.",
      url: "https://jira.company.com/browse/LEGAL-101"
    }
  ];

  let matches: RunbookDoc[] = [];

  if (lowerTopic.includes("pr") || lowerTopic.includes("public") || lowerTopic.includes("social") || lowerTopic.includes("media") || lowerTopic.includes("brand")) {
    matches = [allDocs[0]];
  } else if (lowerTopic.includes("tech") || lowerTopic.includes("sre") || lowerTopic.includes("outage") || lowerTopic.includes("systems") || lowerTopic.includes("factory") || lowerTopic.includes("dns")) {
    matches = [allDocs[1]];
  } else if (lowerTopic.includes("legal") || lowerTopic.includes("law") || lowerTopic.includes("sec") || lowerTopic.includes("compliance") || lowerTopic.includes("battery")) {
    matches = [allDocs[2]];
  } else {
    // Return all if broad keyword
    matches = allDocs;
  }

  const summary = `Found ${matches.length} matching playbook documents for topic '${cleanTopic}'. Playbooks sourced from ${[...new Set(matches.map(d => d.source))].join(", ").toUpperCase()}.`;

  return {
    topic: cleanTopic,
    playbooks: matches,
    summary
  };
}

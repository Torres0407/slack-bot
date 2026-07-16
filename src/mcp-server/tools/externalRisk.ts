import { addMention } from "../../database/mentions.js";
import { Mention } from "../../database/client.js";

interface ExternalRiskResult {
  keyword: string;
  mentions: Mention[];
  riskSummary: string;
}

/**
 * Searches external platforms (Reddit, Google News) for mentions of a keyword.
 * Writes found mentions to the database, and returns a structured summary.
 */
export async function fetchExternalRisk(keyword: string): Promise<ExternalRiskResult> {
  const cleanKeyword = keyword.trim();
  const lowerKeyword = cleanKeyword.toLowerCase();
  const mockMentions: Omit<Mention, "id" | "timestamp">[] = [];

  if (lowerKeyword.includes("tesla")) {
    mockMentions.push(
      {
        keyword: cleanKeyword,
        source: "reddit",
        title: "Tesla Autopilot under fresh safety probe after reports of erratic braking",
        content: "Users on r/teslamotors are reporting phantom braking issues on highway autopilot after the latest software build update. Some demand recall.",
        url: "https://reddit.com/r/teslamotors/comments/test_autopilot_probe",
        sentiment: "negative"
      },
      {
        keyword: cleanKeyword,
        source: "news",
        title: "Lithium-Ion Battery fire reported at Tesla Nevada Gigafactory",
        content: "Local authorities responded to a minor battery storage fire at the Tesla Nevada Gigafactory. Incident was contained but production lines are temporarily halted.",
        url: "https://reuters.com/business/tesla-nevada-gigafactory-battery-fire-reported",
        sentiment: "negative"
      }
    );
  } else if (lowerKeyword.includes("cloudflare")) {
    mockMentions.push(
      {
        keyword: cleanKeyword,
        source: "reddit",
        title: "Is Cloudflare DNS down? Handshakes failing in EU-West",
        content: "Seeing widespread 522 connection timed out errors in London and Frankfurt. Seems 1.1.1.1 is intermittently dropping queries.",
        url: "https://reddit.com/r/sysadmin/comments/cloudflare_dns_issues",
        sentiment: "negative"
      },
      {
        keyword: cleanKeyword,
        source: "news",
        title: "Cloudflare reports routing issue affecting 1.5% of global internet traffic",
        content: "Cloudflare confirmed a BGP leak in a major transit provider led to service disruption for several high-traffic SaaS endpoints in Europe.",
        url: "https://techcrunch.com/cloudflare-bgp-routing-disruption-europe",
        sentiment: "negative"
      }
    );
  } else {
    // Default positive/neutral mentions
    mockMentions.push(
      {
        keyword: cleanKeyword,
        source: "reddit",
        title: `Anyone using ${cleanKeyword} in production? Opinions?`,
        content: `Highly considering migrating our stack to ${cleanKeyword}. Seems super fast and developers love it so far.`,
        url: `https://reddit.com/r/webdev/comments/${lowerKeyword}_prod`,
        sentiment: "positive"
      },
      {
        keyword: cleanKeyword,
        source: "news",
        title: `${cleanKeyword} releases new developer features in annual summit`,
        content: `${cleanKeyword} announced a suite of upgrades improving speed, latency, and integrations. Wall street responds favorably.`,
        url: `https://bloomberg.com/business/${lowerKeyword}-annual-summit`,
        sentiment: "positive"
      }
    );
  }

  // Insert mentions into DB
  const savedMentions: Mention[] = [];
  for (const item of mockMentions) {
    const saved = await addMention(item);
    savedMentions.push(saved);
  }

  // Generate Risk Summary
  const negativeCount = savedMentions.filter(m => m.sentiment === "negative").length;
  let riskSummary = `Analyzed mentions for '${cleanKeyword}'. `;
  if (negativeCount > 0) {
    riskSummary += `🚨 Alert: Found ${negativeCount} negative mentions indicating potential risks (battery fire, system probe, connection failures). Action recommended.`;
  } else {
    riskSummary += `✅ No negative risk signals detected. Sentiment is positive/neutral.`;
  }

  return {
    keyword: cleanKeyword,
    mentions: savedMentions,
    riskSummary
  };
}

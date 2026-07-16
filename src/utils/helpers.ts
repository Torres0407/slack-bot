/**
 * Generates a text-based progress bar representation of threat severity levels.
 * E.g., [████████░░] 8/10
 */
export function getSeverityProgressBar(score: number): string {
  const rounded = Math.min(10, Math.max(0, Math.round(score)));
  const filled = "█".repeat(rounded);
  const empty = "░".repeat(10 - rounded);
  
  let emoji = "🟢";
  if (score >= 8) emoji = "🔴";
  else if (score >= 5) emoji = "🟡";

  return `${emoji} \`[${filled}${empty}]\` *${score}/10*`;
}

/**
 * Capitalizes string inputs.
 */
export function capitalize(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Formats date string to localized readable representation.
 */
export function formatTimestamp(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  } catch (err) {
    return isoString;
  }
}

import { db, Crisis } from "./client.js";

/**
 * Creates a new active crisis incident.
 */
export async function createCrisis(
  crisis: Omit<Crisis, "id" | "created_at" | "updated_at">
): Promise<Crisis> {
  return db.insertCrisis(crisis);
}

/**
 * Updates an existing crisis record.
 */
export async function updateCrisis(
  id: string,
  updates: Partial<Omit<Crisis, "id" | "created_at">>
): Promise<Crisis | null> {
  return db.updateCrisis(id, updates);
}

/**
 * Retrieves a single crisis by its ID.
 */
export async function getCrisis(id: string): Promise<Crisis | null> {
  return db.getCrisis(id);
}

/**
 * Retrieves a crisis associated with a specific Slack channel ID.
 */
export async function getCrisisByChannel(channelId: string): Promise<Crisis | null> {
  return db.getCrisisByChannelId(channelId);
}

/**
 * Gets all crises that are currently in an active or monitoring state.
 */
export async function getActiveCrises(): Promise<Crisis[]> {
  const all = await db.getCrises();
  return all.filter(c => c.status === "active" || c.status === "monitoring");
}

/**
 * Gets all crises recorded in the system.
 */
export async function getAllCrises(): Promise<Crisis[]> {
  return db.getCrises();
}

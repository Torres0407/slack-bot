import { db, Mention } from "./client.js";

/**
 * Saves a new risk signal / external mention in the database.
 */
export async function addMention(mention: Omit<Mention, "id" | "timestamp">): Promise<Mention> {
  return db.insertMention(mention);
}

/**
 * Retrieves all recorded risk signals / external mentions for a specific keyword.
 */
export async function getMentionsByKeyword(keyword: string): Promise<Mention[]> {
  return db.getMentions({ keyword });
}

/**
 * Retrieves all recorded risk signals / external mentions.
 */
export async function getAllMentions(): Promise<Mention[]> {
  return db.getMentions();
}

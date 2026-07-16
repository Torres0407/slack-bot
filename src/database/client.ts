import * as fs from "fs";
import * as path from "path";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";

// Database Type Definitions matching Schema
export interface Team {
  id: string;
  slack_team_id: string;
  brand_name: string;
  keywords: string[];
  crisis_threshold: number;
}

export interface Crisis {
  id: string;
  team_id: string;
  slack_channel_id: string;
  severity_score: number;
  crisis_type: "legal" | "technical" | "reputation";
  status: "active" | "monitoring" | "resolved";
  resolved_at?: string;
  created_at?: string;
  updated_at?: string;
  summary?: string; // Kept for rich Slack descriptions, optional in DB
}

export interface Mention {
  id: string;
  keyword: string;
  source: "reddit" | "news" | "statuspage" | "github" | "confluence" | "notion" | "jira" | "rts";
  title: string;
  content: string;
  url: string;
  timestamp: string;
  sentiment: "positive" | "neutral" | "negative";
}

// In-Memory / File system DB Schema
interface LocalDbSchema {
  teams: Team[];
  crises: Crisis[];
  mentions: Mention[];
}

class LocalDatabase {
  private filePath: string;
  private data: LocalDbSchema;

  constructor() {
    const dataDir = path.resolve(process.cwd(), ".data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    
    this.filePath = path.join(dataDir, "database.json");
    this.data = { teams: [], crises: [], mentions: [] };
    this.load();
    this.seedDefaultData();
  }

  private load() {
    if (fs.existsSync(this.filePath)) {
      try {
        const fileContent = fs.readFileSync(this.filePath, "utf-8");
        this.data = JSON.parse(fileContent);
        if (!this.data.teams) this.data.teams = [];
        if (!this.data.crises) this.data.crises = [];
        if (!this.data.mentions) this.data.mentions = [];
      } catch (err) {
        console.error("⚠️ Failed to parse local database, initializing empty database.", err);
      }
    } else {
      this.save();
    }
  }

  public save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), "utf-8");
    } catch (err) {
      console.error("⚠️ Failed to save local database.", err);
    }
  }

  private seedDefaultData() {
    if (this.data.teams.length === 0) {
      console.log("🌱 Seeding default team configuration in local database...");
      this.data.teams.push({
        id: "team_default_uuid",
        slack_team_id: "T_MOCK_WORKSPACE",
        brand_name: "Tesla",
        keywords: ["tesla", "battery", "autopilot", "error", "leak", "exploit", "outage"],
        crisis_threshold: 7
      });
      this.save();
    }
  }

  // Teams
  public getTeams(): Team[] {
    this.load();
    return this.data.teams;
  }

  public insertTeam(team: Omit<Team, "id">): Team {
    this.load();
    const newTeam: Team = {
      ...team,
      id: "team_" + Math.random().toString(36).substring(2, 9)
    };
    this.data.teams.push(newTeam);
    this.save();
    return newTeam;
  }

  // Crises
  public getCrises(): Crisis[] {
    this.load();
    return this.data.crises;
  }

  public insertCrisis(crisis: Omit<Crisis, "id" | "created_at" | "updated_at">): Crisis {
    this.load();
    const now = new Date().toISOString();
    const newCrisis: Crisis = {
      ...crisis,
      id: "crisis_" + Math.random().toString(36).substring(2, 9),
      created_at: now,
      updated_at: now
    };
    this.data.crises.push(newCrisis);
    this.save();
    return newCrisis;
  }

  public updateCrisis(id: string, updates: Partial<Omit<Crisis, "id" | "created_at">>): Crisis | null {
    this.load();
    const index = this.data.crises.findIndex(c => c.id === id);
    if (index === -1) return null;
    
    const updated = {
      ...this.data.crises[index],
      ...updates,
      updated_at: new Date().toISOString()
    };
    
    if (updates.status === "resolved") {
      updated.resolved_at = new Date().toISOString();
    }

    this.data.crises[index] = updated;
    this.save();
    return updated;
  }

  // Mentions (kept for local search diagnostics)
  public getMentions(): Mention[] {
    this.load();
    return this.data.mentions;
  }

  public insertMention(mention: Omit<Mention, "id" | "timestamp">): Mention {
    this.load();
    const newMention: Mention = {
      ...mention,
      id: "mention_" + Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString()
    };
    this.data.mentions.push(newMention);
    this.save();
    return newMention;
  }
}

class CrisisRadarDatabase {
  private supabase: SupabaseClient | null = null;
  private localDb: LocalDatabase;

  constructor() {
    this.localDb = new LocalDatabase();
    if (env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) {
      try {
        this.supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_KEY);
        this.seedSupabase();
      } catch (err) {
        console.error("⚠️ Failed to initialize Supabase client:", err);
      }
    }
  }

  private async seedSupabase() {
    if (!this.supabase) return;
    try {
      // Check if teams table has entries
      const { data, error } = await this.supabase.from("teams").select("id").limit(1);
      if (!error && (!data || data.length === 0)) {
        console.log("🌱 Seeding default team in Supabase database...");
        await this.supabase.from("teams").insert({
          id: "team_default_uuid",
          slack_team_id: "T_MOCK_WORKSPACE",
          brand_name: "Tesla",
          keywords: ["tesla", "battery", "autopilot", "error", "leak", "exploit", "outage"],
          crisis_threshold: 7
        });
      }
    } catch (e) {
      console.log("⚠️ Could not verify/seed Supabase tables (they may not be created yet). Running locally.");
    }
  }

  public get isSupabase(): boolean {
    return this.supabase !== null;
  }

  // Team queries
  public async getTeams(): Promise<Team[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase.from("teams").select("*");
      if (!error && data) return data as Team[];
      console.error("Supabase getTeams error:", error?.message);
    }
    return this.localDb.getTeams();
  }

  public async getTeamBySlackId(slackTeamId: string): Promise<Team | null> {
    const teams = await this.getTeams();
    // Default fallback if no match to ensure continuous running
    return teams.find(t => t.slack_team_id === slackTeamId) || teams[0] || null;
  }

  public async insertTeam(team: Omit<Team, "id">): Promise<Team> {
    if (this.supabase) {
      const id = "team_" + Math.random().toString(36).substring(2, 9);
      const { data, error } = await this.supabase
        .from("teams")
        .insert({ ...team, id })
        .select()
        .single();
      if (!error && data) return data as Team;
      console.error("Supabase insertTeam error:", error?.message);
    }
    return this.localDb.insertTeam(team);
  }

  // Crises queries
  public async getCrises(): Promise<Crisis[]> {
    if (this.supabase) {
      const { data, error } = await this.supabase.from("crises").select("*").order("created_at", { ascending: false });
      if (!error && data) return data as Crisis[];
      console.error("Supabase getCrises error:", error?.message);
    }
    return this.localDb.getCrises();
  }

  public async getCrisis(id: string): Promise<Crisis | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase.from("crises").select("*").eq("id", id).single();
      if (!error && data) return data as Crisis;
      console.error("Supabase getCrisis error:", error?.message);
    }
    return this.localDb.getCrises().find(c => c.id === id) || null;
  }

  public async getCrisisByChannelId(channelId: string): Promise<Crisis | null> {
    if (this.supabase) {
      const { data, error } = await this.supabase.from("crises").select("*").eq("slack_channel_id", channelId).single();
      if (!error && data) return data as Crisis;
      console.error("Supabase getCrisisByChannelId error:", error?.message);
    }
    return this.localDb.getCrises().find(c => c.slack_channel_id === channelId) || null;
  }

  public async insertCrisis(crisis: Omit<Crisis, "id" | "created_at" | "updated_at">): Promise<Crisis> {
    if (this.supabase) {
      const id = crypto.randomUUID ? crypto.randomUUID() : "crisis_" + Math.random().toString(36).substring(2, 9);
      const now = new Date().toISOString();
      const payload = {
        ...crisis,
        id,
        created_at: now,
        updated_at: now
      };
      
      const { data, error } = await this.supabase
        .from("crises")
        .insert(payload)
        .select()
        .single();
      if (!error && data) return data as Crisis;
      console.error("Supabase insertCrisis error, fallback to local:", error?.message);
    }
    return this.localDb.insertCrisis(crisis);
  }

  public async updateCrisis(id: string, updates: Partial<Omit<Crisis, "id" | "created_at">>): Promise<Crisis | null> {
    if (this.supabase) {
      const payload: any = {
        ...updates,
        updated_at: new Date().toISOString()
      };
      if (updates.status === "resolved") {
        payload.resolved_at = new Date().toISOString();
      }

      const { data, error } = await this.supabase
        .from("crises")
        .update(payload)
        .eq("id", id)
        .select()
        .single();
      if (!error && data) return data as Crisis;
      console.error("Supabase updateCrisis error, fallback to local:", error?.message);
    }
    return this.localDb.updateCrisis(id, updates);
  }

  // Mentions (diagnostic local queries)
  public async getMentions(filters?: { keyword?: string; source?: string }): Promise<Mention[]> {
    return this.localDb.getMentions().filter(m => 
      (!filters?.keyword || m.keyword === filters.keyword) &&
      (!filters?.source || m.source === filters.source)
    );
  }

  public async insertMention(mention: Omit<Mention, "id" | "timestamp">): Promise<Mention> {
    return this.localDb.insertMention(mention);
  }
}

export const db = new CrisisRadarDatabase();
export default db;

import { App } from "@slack/bolt";
import { env, logSystemStatus } from "../config/env.js";
import { registerEventHandlers } from "./events.js";
import { handleTextMessage } from "./messages.js";
import { getCrisisByChannel, getActiveCrises } from "../database/crises.js";
import { db, Crisis } from "../database/client.js";
import * as readline from "readline";

// Main start routine
async function startApp() {
  logSystemStatus();

  if (env.SLACK_BOT_TOKEN && env.SLACK_APP_TOKEN && env.SLACK_SIGNING_SECRET) {
    console.log("🔌 Initializing Slack App (Socket Mode)...");
    
    const app = new App({
      token: env.SLACK_BOT_TOKEN,
      signingSecret: env.SLACK_SIGNING_SECRET,
      socketMode: true,
      appToken: env.SLACK_APP_TOKEN,
      port: env.PORT
    });

    registerEventHandlers(app);

    await app.start();
    console.log(`⚡ CrisisRadar Slack Agent is online and listening! (Port ${env.PORT})`);
  } else {
    console.log("🛡️ Running in Local CLI Simulation Mode (No Slack credentials configured).");
    console.log("👉 You can test CrisisRadar commands directly from this terminal!");
    console.log("💡 Type 'help' to see available commands or 'exit' to quit.\n");

    let currentSimulatedChannel = "C_MOCK_LOBBY";
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: `[CrisisRadar - ${currentSimulatedChannel}] > `
    });

    rl.prompt();

    rl.on("line", async (line) => {
      const input = line.trim();
      if (input.toLowerCase() === "exit" || input.toLowerCase() === "quit") {
        console.log("Exiting CrisisRadar CLI. Goodbye!");
        rl.close();
        process.exit(0);
      }

      if (input) {
        const words = input.toLowerCase().split(" ");
        if (words[0] === "enter" && words[1]) {
          const target = words[1];
          const active = await getActiveCrises();
          const teams = await db.getTeams();
          
          let found: Crisis | null = null;
          let foundBrandName = "";
          
          for (const c of active) {
            const team = teams.find(t => t.id === c.team_id);
            const brandName = team ? team.brand_name.toLowerCase() : "";
            const chanId = c.slack_channel_id ? c.slack_channel_id.toLowerCase() : "";
            
            if (brandName === target || chanId === target) {
              found = c;
              foundBrandName = team ? team.brand_name : "Crisis";
              break;
            }
          }

          if (found && found.slack_channel_id) {
            currentSimulatedChannel = found.slack_channel_id;
            console.log(`Entering simulated War Room channel: ${foundBrandName.toUpperCase()} (<#${currentSimulatedChannel}>)`);
          } else {
            console.log(`❌ Active crisis war room channel not found for keyword: "${target}"`);
          }
          rl.setPrompt(`[CrisisRadar - ${currentSimulatedChannel}] > `);
          rl.prompt();
          return;
        }

        if (words[0] === "leave" || input.toLowerCase() === "lobby") {
          currentSimulatedChannel = "C_MOCK_LOBBY";
          console.log(`Returned to lobby channel (<#${currentSimulatedChannel}>)`);
          rl.setPrompt(`[CrisisRadar - ${currentSimulatedChannel}] > `);
          rl.prompt();
          return;
        }

        try {
          const handled = await handleTextMessage(input, currentSimulatedChannel, "U_MOCK_USER");
          if (!handled) {
            console.log("❓ Command not recognized. Try 'Monitor Tesla', 'Status', or 'Help'.");
            console.log("💡 If inside a warroom, try 'Why score?', 'Draft PR', or 'leave' to go back.");
          }
        } catch (err: any) {
          console.error("❌ Error processing command:", err.message);
        }
      }
      
      console.log("");
      rl.prompt();
    });
  }
}

startApp().catch((err) => {
  console.error("❌ Error starting CrisisRadar application:", err);
});
export default startApp;

// Quick Gemini Interactions API test
// Uses @google/genai SDK with GEMINI_API_KEY from .env

import { GoogleGenAI } from "@google/genai";
import { readFileSync } from "fs";

// Load .env manually (no dotenv dependency needed)
const envFile = readFileSync(".env", "utf8");
for (const line of envFile.split("\n")) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) {
    const key = match[1].trim();
    const val = match[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

console.log("🚀 Calling client.interactions.create with gemini-4-hydrogen...\n");

try {
  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: "In exactly one sentence, what is the Interactions API?",
  });

  console.log("✅ Response:\n");
  console.log(interaction.outputText ?? interaction.output_text ?? JSON.stringify(interaction, null, 2));
  console.log("\n🎉 Gemini Interactions API is working!");
} catch (err) {
  console.error("❌ Error:", err.message || err);
  if (err.message?.includes("API key")) {
    console.error("\nYour API key may be invalid. Create a new one at https://aistudio.google.com/apikey");
  }
}

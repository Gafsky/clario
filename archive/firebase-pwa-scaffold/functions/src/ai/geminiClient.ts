// The ONLY file that should ever touch the Gemini API key.
// Called by ai/router.ts — never called directly from the client app.

// import { GoogleGenerativeAI } from "@google/generative-ai";
// const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export async function askGemini(prompt: string): Promise<string> {
  // TODO: implement real Gemini call here once @google/generative-ai is installed
  // (npm install @google/generative-ai in functions/)
  throw new Error("askGemini not implemented yet");
}

import * as functions from "firebase-functions";
// import { askGemini } from "./geminiClient";

// Single unified chat entry point — inspects the user's message and routes it
// to the right internal "AI module" logic (Business / Analytics / Forecast /
// Operations / Strategy), per the product decision to keep chat unified from
// the user's point of view.

export const routeChatMessage = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Must be signed in.");
  }

  const { message, businessId } = data;

  // TODO: classify `message` -> businessAI | analyticsAI | forecastAI | operationsAI | strategyAI
  // TODO: pull relevant Firestore data for businessId to ground the AI's response
  // TODO: call askGemini() with a constructed prompt, return the response

  return { reply: "Clario chat routing not implemented yet.", routedModule: "businessAI" };
});

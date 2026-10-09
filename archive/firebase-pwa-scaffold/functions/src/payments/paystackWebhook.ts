import * as functions from "firebase-functions";

// Receives payment confirmation events from Paystack and updates the
// business's subscriptionStatus/subscriptionTier in Firestore accordingly.
// PAYSTACK_SECRET_KEY lives in functions/.env or Secret Manager — never in the client.

export const paystackWebhook = functions.https.onRequest(async (req, res) => {
  // TODO: verify the request signature against PAYSTACK_SECRET_KEY before trusting it
  // TODO: on successful payment, update businesses/{businessId}.subscriptionStatus
  res.status(501).send("Paystack webhook not implemented yet");
});

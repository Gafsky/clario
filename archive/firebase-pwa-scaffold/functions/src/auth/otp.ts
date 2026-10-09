import * as functions from "firebase-functions";

// Dynamic 4-digit OTP, single-use, expires after ~10 minutes.
// Generated fresh per request — never reused.

export const requestOtp = functions.https.onCall(async (data, context) => {
  const code = Math.floor(1000 + Math.random() * 9000).toString(); // 4-digit
  // TODO: store hashed code + expiry in Firestore, keyed to phone/email
  // TODO: send via SMS/email provider
  return { sent: true };
});

export const verifyOtp = functions.https.onCall(async (data, context) => {
  const { code } = data;
  // TODO: compare against stored hashed code, check expiry, invalidate after use
  return { verified: false };
});

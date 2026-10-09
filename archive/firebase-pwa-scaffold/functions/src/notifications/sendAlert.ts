import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

// Sends a push notification (FCM) for critical/warning alerts,
// per the product decision: urgent issues reach the owner via push notification.

export const sendAlert = functions.firestore
  .document("businesses/{businessId}/alerts/{alertId}")
  .onCreate(async (snap, context) => {
    const alert = snap.data();
    if (alert.severity !== "critical" && alert.severity !== "warning") return;

    // TODO: look up the owner's FCM token and send via admin.messaging().send(...)
  });

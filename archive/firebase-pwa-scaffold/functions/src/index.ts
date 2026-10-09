import * as admin from "firebase-admin";
admin.initializeApp();

// This file wires together all Cloud Functions.
// Each module below is a stub — see CLARIO_ARCHITECTURE.md section 2 for what each owns.

export { routeChatMessage } from "./ai/router";
export { onSaleCreated } from "./triggers/onSaleCreated";
export { requestOtp, verifyOtp } from "./auth/otp";
export { paystackWebhook } from "./payments/paystackWebhook";
export { sendAlert } from "./notifications/sendAlert";

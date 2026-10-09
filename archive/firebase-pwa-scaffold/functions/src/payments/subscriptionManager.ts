// Handles the 90-day trial -> read-only -> paid subscription lifecycle.
export async function checkTrialStatus(businessId: string) {
  // TODO: compare businesses/{businessId}.trialEndsAt to now
  // TODO: if expired and unpaid, set subscriptionStatus to "readOnly"
  throw new Error("checkTrialStatus not implemented yet");
}

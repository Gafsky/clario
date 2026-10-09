import * as functions from "firebase-functions";
import * as admin from "firebase-admin";

// Applies inventory deltas atomically (via transaction) when a sale is logged,
// so two staff members logging sales offline never overwrite each other's
// stock changes — this is the core of the "conflict-free sync" mechanism.

export const onSaleCreated = functions.firestore
  .document("businesses/{businessId}/sales/{saleId}")
  .onCreate(async (snap, context) => {
    const sale = snap.data();
    const { businessId } = context.params;

    // TODO: if sale.type === "sale" and linked to a productId, run a Firestore
    // transaction to decrement products/{productId}.quantity by sale.quantity
    // TODO: after updating stock, check against lowStockThreshold and create
    // an alert doc if it's now below threshold
    // TODO: recalculate and write the new Health Score
    // TODO: write an auditLog entry for this change
  });

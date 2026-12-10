const VALID_DELIVERY_STATUSES = new Set(["PREPARING", "ON_THE_WAY", "ARRIVED"]);

export function createOrderService() {
  return Object.freeze({
    normalizeFulfillmentMethod: (value) => value === "DELIVERY" ? "DELIVERY" : "SELF_PICKUP",
    isValidDeliveryStatus: (value) => VALID_DELIVERY_STATUSES.has(value),
    calculateCents: (amount) => Math.round(Number(amount) * 100),
    mergeFarmerUpdate(previous, input, farmerUserId) {
      const reports = Array.isArray(previous.reports) ? [...previous.reports] : [];
      if (input.report !== undefined) {
        const report = input.report;
        reports.unshift({
          id: typeof report.id === "string" ? report.id.slice(0, 80) : `report-${Date.now()}`,
          condition: typeof report.condition === "string" ? report.condition.slice(0, 100) : "",
          percentage: Number.isFinite(Number(report.percentage))
            ? Math.max(0, Math.min(100, Number(report.percentage)))
            : null,
          note: report.note.trim().slice(0, 5000),
          createdAt: typeof report.createdAt === "string" ? report.createdAt : new Date().toISOString(),
        });
      }
      return {
        ...previous,
        farmerUserId,
        deliveryStatus: input.deliveryStatus ?? previous.deliveryStatus ?? "PREPARING",
        courierInfo: typeof input.courierInfo === "string" ? input.courierInfo.trim().slice(0, 200) : previous.courierInfo || "",
        estimatedArrival: typeof input.estimatedArrival === "string" ? input.estimatedArrival.trim().slice(0, 100) : previous.estimatedArrival || "",
        pickupSchedule: typeof input.pickupSchedule === "string" ? input.pickupSchedule.trim().slice(0, 100) : previous.pickupSchedule || "",
        reports,
        updatedAt: new Date().toISOString(),
      };
    },
  });
}

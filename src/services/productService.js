export function createProductService() {
  return Object.freeze({
    isValidType: (type) => ["READY_STOCK", "PRE_ORDER"].includes(type),
    parseHarvestDate(value) {
      if (value === undefined || value === null || value === "") return { valid: true, date: null };
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? { valid: false, date: null } : { valid: true, date };
    },
  });
}

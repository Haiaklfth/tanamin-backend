const ALLOWED_ADMIN_DECISIONS = new Set(["APPROVED", "REJECTED"]);

export function createAdminService() {
  return Object.freeze({
    isValidDecision: (status) => ALLOWED_ADMIN_DECISIONS.has(status),
  });
}

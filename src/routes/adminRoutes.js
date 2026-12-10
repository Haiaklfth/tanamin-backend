import express from "express";
import { authenticateToken, authorizeRoles } from "../middleware/auth.js";

export function createAdminRoutes(controllers) {
  const router = express.Router();
  router.get("/api/admin/test", authenticateToken, authorizeRoles("ADMIN"), controllers.adminTest);

  router.get("/api/admin/farmers/pending", authenticateToken, authorizeRoles("ADMIN"), controllers.listPendingFarmers);

  router.patch("/api/admin/farmers/:id/status", authenticateToken, authorizeRoles("ADMIN"), controllers.updateFarmerStatus);

  router.get("/api/admin/products/pending", authenticateToken, authorizeRoles("ADMIN"), controllers.listPendingProducts);

  router.get("/api/admin/products/stock", authenticateToken, authorizeRoles("ADMIN"), controllers.listProductStock);

  router.get("/api/admin/payments/pending", authenticateToken, authorizeRoles("ADMIN"), controllers.listPendingPayments);

  router.get("/api/admin/payments/:id/proof", authenticateToken, authorizeRoles("ADMIN"), controllers.getPaymentProof);

  router.patch("/api/admin/payments/:id/status", authenticateToken, authorizeRoles("ADMIN"), controllers.updatePaymentStatus);

  router.patch("/api/admin/products/:id/status", authenticateToken, authorizeRoles("ADMIN"), controllers.updateProductStatus);
  return router;
}


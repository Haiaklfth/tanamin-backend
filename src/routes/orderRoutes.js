import express from "express";
import { authenticateToken, authorizeRoles } from "../middleware/auth.js";

export function createOrderRoutes(controllers) {
  const router = express.Router();
  router.post("/api/orders", authenticateToken, authorizeRoles("CUSTOMER"), controllers.createOrder);

  router.get("/api/orders/:orderId/farmer-update", authenticateToken, authorizeRoles("FARMER"), controllers.getFarmerOrderUpdate);

  router.patch("/api/orders/:orderId/farmer-update", authenticateToken, authorizeRoles("FARMER"), controllers.updateFarmerOrder);

  router.get("/api/orders/my-orders", authenticateToken, authorizeRoles("CUSTOMER"), controllers.listCustomerOrders);

  router.post("/api/orders/:orderId/payment", authenticateToken, authorizeRoles("CUSTOMER"), controllers.parsePaymentUpload, controllers.uploadPaymentProof);
  return router;
}


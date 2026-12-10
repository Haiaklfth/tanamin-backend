import express from "express";
import { authenticateToken, authorizeRoles } from "../middleware/auth.js";

export function createFarmerRoutes(controllers) {
  const router = express.Router();
  router.patch("/api/farmer/products/:id/stock", authenticateToken, authorizeRoles("FARMER"), controllers.updateProductStock);
  return router;
}


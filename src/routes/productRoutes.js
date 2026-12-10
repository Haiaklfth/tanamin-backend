import express from "express";
import { authenticateToken, authorizeRoles } from "../middleware/auth.js";

export function createProductRoutes(controllers) {
  const router = express.Router();
  router.get("/api/products", controllers.listApprovedProducts);

  router.get("/api/products/:id", controllers.getApprovedProduct);

  router.post("/api/products", authenticateToken, authorizeRoles("FARMER"), controllers.createProduct);
  return router;
}


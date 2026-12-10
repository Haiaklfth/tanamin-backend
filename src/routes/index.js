import express from "express";
import { createAuthRoutes } from "./authRoutes.js";
import { createAdminRoutes } from "./adminRoutes.js";
import { createFarmerRoutes } from "./farmerRoutes.js";
import { createOrderRoutes } from "./orderRoutes.js";
import { createProductRoutes } from "./productRoutes.js";
import { createSystemRoutes } from "./systemRoutes.js";

export function createApiRoutes(controllers) {
  const router = express.Router();
  router.use("/api/auth", createAuthRoutes(controllers.authController));
  router.use(createSystemRoutes(controllers.systemController));
  router.use(createProductRoutes(controllers.productController));
  router.use(createFarmerRoutes(controllers.farmerController));
  router.use(createAdminRoutes(controllers.adminController));
  router.use(createOrderRoutes(controllers.orderController));
  return router;
}

import express from "express";
import { authenticateToken, authorizeRoles } from "../middleware/auth.js";

export function createSystemRoutes(controllers) {
  const router = express.Router();
  router.get("/", controllers.welcome);

  router.get("/api/health", controllers.health);

  router.get("/api/db-check", controllers.databaseCheck);

  router.get("/api/auth/me", authenticateToken, controllers.currentUser);
  return router;
}


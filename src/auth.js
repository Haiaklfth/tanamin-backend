import prisma from "./prisma.js";
import { createAuthController } from "./controllers/authController.js";
import { createAuthRepository } from "./repositories/authRepository.js";
import { createAuthService } from "./services/authService.js";
import { createAuthRoutes } from "./routes/authRoutes.js";

const router = createAuthRoutes(
  createAuthController(createAuthService({ authRepository: createAuthRepository(prisma) })),
);

export default router;

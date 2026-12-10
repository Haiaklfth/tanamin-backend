import prisma from "./prisma.js";
import { createAuthController } from "./controllers/authController.js";
import { createAdminController } from "./controllers/adminController.js";
import { createFarmerController } from "./controllers/farmerController.js";
import { createOrderController } from "./controllers/orderController.js";
import { createProductController } from "./controllers/productController.js";
import { createSystemController } from "./controllers/systemController.js";
import { createRepositories } from "./repositories/index.js";
import { createServices } from "./services/index.js";

export function createApplicationContainer(database = prisma) {
  const repositories = createRepositories(database);
  const services = createServices(repositories);
  const paymentDependencies = {
    databaseRepository: repositories.databaseRepository,
    farmerRepository: repositories.farmerRepository,
    orderRepository: repositories.orderRepository,
    paymentRepository: repositories.paymentRepository,
    productRepository: repositories.productRepository,
  };

  return Object.freeze({
    authController: createAuthController(services.authService),
    systemController: createSystemController({ databaseRepository: repositories.databaseRepository }),
    productController: createProductController({
      productRepository: repositories.productRepository,
      farmerRepository: repositories.farmerRepository,
      productService: services.productService,
    }),
    farmerController: createFarmerController({
      productRepository: repositories.productRepository,
      farmerRepository: repositories.farmerRepository,
    }),
    adminController: createAdminController({
      ...paymentDependencies,
      adminService: services.adminService,
      uploadDir: services.paymentProofService.uploadDir,
    }),
    orderController: createOrderController({
      databaseRepository: repositories.databaseRepository,
      orderRepository: repositories.orderRepository,
      paymentProofService: services.paymentProofService,
      orderService: services.orderService,
    }),
  });
}

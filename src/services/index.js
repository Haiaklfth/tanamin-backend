import { createAuthService } from "./authService.js";
import { createAdminService } from "./adminService.js";
import { createOrderService } from "./orderService.js";
import { createPaymentProofService } from "./paymentProofService.js";
import { createProductService } from "./productService.js";

export function createServices(repositories) {
  const paymentProofService = createPaymentProofService({
    paymentRepository: repositories.paymentRepository,
  });
  return Object.freeze({
    adminService: createAdminService(),
    authService: createAuthService({ authRepository: repositories.authRepository }),
    orderService: createOrderService(),
    paymentProofService,
    productService: createProductService(),
  });
}

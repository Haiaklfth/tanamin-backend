import { createAuthRepository } from "./authRepository.js";
import { createDatabaseRepository } from "./databaseRepository.js";
import { createFarmerRepository } from "./farmerRepository.js";
import { createOrderRepository } from "./orderRepository.js";
import { createPaymentRepository } from "./paymentRepository.js";
import { createProductRepository } from "./productRepository.js";
import { createUserRepository } from "./userRepository.js";

export function createRepositories(prisma) {
  const userRepository = createUserRepository(prisma);
  return Object.freeze({
    authRepository: createAuthRepository(prisma, userRepository),
    databaseRepository: createDatabaseRepository(prisma),
    farmerRepository: createFarmerRepository(prisma),
    orderRepository: createOrderRepository(prisma),
    paymentRepository: createPaymentRepository(prisma),
    productRepository: createProductRepository(prisma),
    userRepository,
  });
}

import { createUserRepository } from "./userRepository.js";

export function createAuthRepository(prisma, userRepository = createUserRepository(prisma)) {
  return Object.freeze({
    findUserByEmail: (email) => userRepository.findByEmail(email),
    createUserWithFarmerProfile: (userData, farmerData) =>
      prisma.$transaction(async (tx) => {
        const user = await userRepository.create(userData, tx);
        if (farmerData) {
          await tx.farmerProfile.create({ data: { userId: user.id, ...farmerData } });
        }
        return user;
      }),
  });
}

export function createFarmerRepository(prisma) {
  const model = prisma.farmerProfile;
  return Object.freeze({
    findUnique: (args) => model.findUnique(args),
    findMany: (args) => model.findMany(args),
    updateMany: (args) => model.updateMany(args),
  });
}

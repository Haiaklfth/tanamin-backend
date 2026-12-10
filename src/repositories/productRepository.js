export function createProductRepository(prisma) {
  const model = prisma.product;
  return Object.freeze({
    findMany: (args) => model.findMany(args),
    findFirst: (args) => model.findFirst(args),
    findUnique: (args) => model.findUnique(args),
    create: (args) => model.create(args),
    updateMany: (args) => model.updateMany(args),
  });
}

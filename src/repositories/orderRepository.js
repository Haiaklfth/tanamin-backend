export function createOrderRepository(prisma) {
  const model = prisma.order;
  return Object.freeze({
    findFirst: (args) => model.findFirst(args),
    findMany: (args) => model.findMany(args),
    create: (args) => model.create(args),
    update: (args) => model.update(args),
    transaction: (callback) => prisma.$transaction(callback),
  });
}

export function createPaymentRepository(prisma) {
  const model = prisma.payment;
  return Object.freeze({
    findFirst: (args) => model.findFirst(args),
    findMany: (args) => model.findMany(args),
    findUnique: (args) => model.findUnique(args),
    create: (args) => model.create(args),
  });
}

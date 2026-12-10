export function createDatabaseRepository(prisma) {
  return Object.freeze({
    queryRaw: (...args) => prisma.$queryRaw(...args),
    transaction: (callback) => prisma.$transaction(callback),
  });
}

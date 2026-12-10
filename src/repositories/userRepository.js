export function createUserRepository(prisma) {
  return Object.freeze({
    findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
    create: (data, client = prisma) => client.user.create({ data }),
  });
}

export function createAuthController(authService) {
  return Object.freeze({
    register: async (req, res) => {
      const result = await authService.register(req.body);
      return res.status(result.statusCode).json(result.body);
    },
    login: async (req, res) => {
      const result = await authService.login(req.body);
      return res.status(result.statusCode).json(result.body);
    },
  });
}

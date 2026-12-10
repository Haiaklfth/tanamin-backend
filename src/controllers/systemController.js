export function createSystemController(dependencies) {
  const { databaseRepository } = dependencies;
  return {
    welcome: (req, res) => {
      res.json({
        message: "Welcome to TANAMIN API!",
        status: "success",
      });
    },
    health: (req, res) => {
      res.json({
        app: "TANAMIN",
        status: "OK",
        message: "Backend berjalan dengan baik",
      });
    },
    databaseCheck: async (req, res) => {
      try {
        await databaseRepository.queryRaw`SELECT 1`;
    
        return res.json({
          status: "OK",
          message: "Database TANAMIN berhasil terhubung",
        });
      } catch (error) {
        console.error("Database error:", error.message);
    
        return res.status(500).json({
          status: "ERROR",
          message: "Database gagal terhubung",
        });
      }
    },
    currentUser: (req, res) => {
      return res.json({
        status: "OK",
        message: "Token valid",
        data: {
          userId: req.user.userId,
          role: req.user.role,
        },
      });
    }
  };
}

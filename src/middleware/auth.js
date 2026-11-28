import jwt from "jsonwebtoken";

export function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  // Token harus dikirim melalui header Authorization
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      status: "ERROR",
      message: "Token autentikasi tidak ditemukan",
    });
  }

  const token = authHeader.split(" ")[1];

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET belum diatur");

    return res.status(500).json({
      status: "ERROR",
      message: "Konfigurasi autentikasi belum siap",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = {
      userId: decoded.userId,
      role: decoded.role,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      status: "ERROR",
      message: "Token tidak valid atau sudah kedaluwarsa",
    });
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        status: "ERROR",
        message: "Kamu tidak memiliki izin untuk mengakses fitur ini",
      });
    }

    next();
  };
}

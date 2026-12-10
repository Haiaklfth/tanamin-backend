export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const statusCode = Number(error.statusCode || error.status) || 500;
  if (statusCode >= 500) console.error("Unhandled API error:", error);
  return res.status(statusCode).json({
    status: "ERROR",
    message: statusCode >= 500 ? "Terjadi kesalahan pada server" : error.message,
  });
}

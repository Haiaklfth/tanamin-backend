import fs from "fs";
import path from "path";
export function createAdminController(dependencies) {
  const { productRepository, farmerRepository, paymentRepository, databaseRepository, adminService, uploadDir } = dependencies;

  return {
    adminTest: (req, res) => {
        return res.json({
          status: "OK",
          message: "Akses admin berhasil",
        });
      },
    listPendingFarmers: async (req, res) => {
        try {
          const farmers = await farmerRepository.findMany({
            where: { status: "PENDING" },
            select: {
              id: true,
              farmName: true,
              location: true,
              status: true,
              createdAt: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
            orderBy: { createdAt: "asc" },
          });
    
          return res.json({
            status: "OK",
            message: "Daftar petani menunggu persetujuan",
            data: farmers,
          });
        } catch (error) {
          console.error("Error mengambil petani pending:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengambil daftar petani",
          });
        }
      },
    updateFarmerStatus: async (req, res) => {
        try {
          const { status } = req.body;
    
          if (!adminService.isValidDecision(status)) {
            return res.status(400).json({
              status: "ERROR",
              message: "Status hanya boleh APPROVED atau REJECTED",
            });
          }
    
          const farmer = await farmerRepository.findUnique({
            where: { id: req.params.id },
          });
    
          if (!farmer) {
            return res.status(404).json({
              status: "ERROR",
              message: "Profil petani tidak ditemukan",
            });
          }
    
          if (farmer.status !== "PENDING") {
            return res.status(409).json({
              status: "ERROR",
              message: "Profil petani ini sudah diproses",
            });
          }
    
          const updateResult = await farmerRepository.updateMany({
            where: { id: farmer.id, status: "PENDING" },
            data: { status },
          });
    
          if (updateResult.count !== 1) {
            const currentFarmer = await farmerRepository.findUnique({
              where: { id: req.params.id },
              select: { id: true },
            });
    
            if (!currentFarmer) {
              return res.status(404).json({
                status: "ERROR",
                message: "Profil petani tidak ditemukan",
              });
            }
    
            return res.status(409).json({
              status: "ERROR",
              message: "Profil petani ini sudah diproses",
            });
          }
    
          const updatedFarmer = await farmerRepository.findUnique({
            where: { id: farmer.id },
            select: {
              id: true,
              farmName: true,
              location: true,
              status: true,
            },
          });
    
          return res.json({
            status: "OK",
            message:
              status === "APPROVED"
                ? "Petani berhasil disetujui"
                : "Pendaftaran petani ditolak",
            data: updatedFarmer,
          });
        } catch (error) {
          console.error("Error mengubah status petani:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengubah status petani",
          });
        }
      },
    listPendingProducts: async (req, res) => {
        try {
          const products = await productRepository.findMany({
            where: { status: "PENDING" },
            include: {
              farmer: {
                select: {
                  id: true,
                  farmName: true,
                  location: true,
                },
              },
            },
            orderBy: { createdAt: "asc" },
          });
    
          return res.json({
            status: "OK",
            message: "Daftar produk menunggu persetujuan",
            data: products,
          });
        } catch (error) {
          console.error("Error mengambil produk pending:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengambil daftar produk",
          });
        }
      },
    listProductStock: async (req, res) => {
        try {
          const products = await productRepository.findMany({
            include: {
              farmer: {
                select: {
                  id: true,
                  farmName: true,
                  location: true,
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                    },
                  },
                },
              },
            },
            orderBy: {
              updatedAt: "desc",
            },
          });
    
          return res.json({
            status: "OK",
            message: "Berhasil mengambil monitoring stok produk",
            data: products,
          });
        } catch (error) {
          console.error("Error mengambil monitoring stok:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengambil data stok produk",
          });
        }
      },
    listPendingPayments: async (req, res) => {
        try {
          const payments = await paymentRepository.findMany({
            where: {
              status: "PENDING",
            },
            include: {
              order: {
                select: {
                  id: true,
                  customerId: true,
                  totalAmount: true,
                  status: true,
                  customer: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                    },
                  },
                  items: {
                    include: {
                      product: {
                        select: {
                          id: true,
                          name: true,
                        },
                      },
                    },
                  },
                },
              },
            },
            orderBy: {
              createdAt: "asc",
            },
          });
    
          return res.json({
            status: "OK",
            message: "Daftar pembayaran menunggu verifikasi",
            data: payments.map((payment) => ({
              ...payment,
              proofImageUrl: `/api/admin/payments/${encodeURIComponent(payment.id)}/proof`,
            })),
          });
        } catch (error) {
          console.error("Error mengambil pembayaran pending:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengambil daftar pembayaran",
          });
        }
      },
    getPaymentProof: async (req, res) => {
        try {
          const payment = await paymentRepository.findUnique({
            where: { id: req.params.id },
            select: { proofImagePath: true },
          });
    
          if (!payment) {
            return res.status(404).json({
              status: "ERROR",
              message: "Pembayaran tidak ditemukan",
            });
          }
    
          const filename = payment.proofImagePath;
          const contentTypes = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
          };
          const extension = typeof filename === "string" ? path.extname(filename).toLowerCase() : "";
    
          if (
            !filename ||
            path.basename(filename) !== filename ||
            !contentTypes[extension]
          ) {
            return res.status(404).json({
              status: "ERROR",
              message: "File bukti pembayaran tidak ditemukan",
            });
          }
    
          const uploadRoot = await fs.promises.realpath(uploadDir);
          const proofPath = await fs.promises.realpath(path.join(uploadRoot, filename));
    
          if (path.dirname(proofPath) !== uploadRoot) {
            return res.status(404).json({
              status: "ERROR",
              message: "File bukti pembayaran tidak ditemukan",
            });
          }
    
          const proofStats = await fs.promises.stat(proofPath);
          if (!proofStats.isFile()) {
            return res.status(404).json({
              status: "ERROR",
              message: "File bukti pembayaran tidak ditemukan",
            });
          }
    
          return res.sendFile(
            proofPath,
            {
              headers: {
                "Content-Type": contentTypes[extension],
                "Content-Disposition": "inline",
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
              },
            },
            (error) => {
              if (!error || res.headersSent) return;
    
              if (error.code === "ENOENT") {
                return res.status(404).json({
                  status: "ERROR",
                  message: "File bukti pembayaran tidak ditemukan",
                });
              }
    
              console.error("Error mengirim bukti pembayaran:", error);
              return res.status(500).json({
                status: "ERROR",
                message: "Gagal mengambil bukti pembayaran",
              });
            },
          );
        } catch (error) {
          if (error.code === "ENOENT") {
            return res.status(404).json({
              status: "ERROR",
              message: "File bukti pembayaran tidak ditemukan",
            });
          }
    
          console.error("Error mengambil bukti pembayaran:", error);
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengambil bukti pembayaran",
          });
        }
      },
    updatePaymentStatus: async (req, res) => {
        try {
          const { status, rejectionReason } = req.body ?? {};
    
          if (!adminService.isValidDecision(status)) {
            return res.status(400).json({
              status: "ERROR",
              message: "Status hanya boleh APPROVED atau REJECTED",
            });
          }
    
          if (
            status === "REJECTED" &&
            (typeof rejectionReason !== "string" || !rejectionReason.trim())
          ) {
            return res.status(400).json({
              status: "ERROR",
              message: "Alasan penolakan wajib diisi",
            });
          }
    
          const payment = await paymentRepository.findUnique({
            where: { id: req.params.id },
          });
    
          if (!payment) {
            return res.status(404).json({
              status: "ERROR",
              message: "Pembayaran tidak ditemukan",
            });
          }
    
          if (payment.status !== "PENDING") {
            return res.status(409).json({
              status: "ERROR",
              message: "Pembayaran ini sudah diproses",
            });
          }
    
          const updatedPayment = await databaseRepository.transaction(async (tx) => {
            const result = await tx.payment.updateMany({
              where: { id: payment.id, status: "PENDING" },
              data: {
                status,
                rejectionReason:
                  status === "REJECTED" ? rejectionReason.trim() : null,
                verifiedAt: new Date(),
              },
            });
    
            if (result.count !== 1) {
              return null;
            }
    
            if (status === "APPROVED") {
              await tx.order.update({
                where: { id: payment.orderId },
                data: { status: "CONFIRMED" },
              });
            }
    
            return tx.payment.findUnique({ where: { id: payment.id } });
          });
    
          if (!updatedPayment) {
            return res.status(409).json({
              status: "ERROR",
              message: "Pembayaran ini sudah diproses",
            });
          }
    
          return res.json({
            status: "OK",
            message:
              status === "APPROVED"
                ? "Pembayaran berhasil disetujui"
                : "Pembayaran berhasil ditolak",
            data: updatedPayment,
          });
        } catch (error) {
          console.error("Error memverifikasi pembayaran:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal memverifikasi pembayaran",
          });
        }
      },
    updateProductStatus: async (req, res) => {
        try {
          const { status } = req.body;
    
          if (!adminService.isValidDecision(status)) {
            return res.status(400).json({
              status: "ERROR",
              message: "Status hanya boleh APPROVED atau REJECTED",
            });
          }
    
          const product = await productRepository.findUnique({
            where: { id: req.params.id },
          });
    
          if (!product) {
            return res.status(404).json({
              status: "ERROR",
              message: "Produk tidak ditemukan",
            });
          }
    
          if (product.status !== "PENDING") {
            return res.status(409).json({
              status: "ERROR",
              message: "Produk ini sudah diproses",
            });
          }
    
          const updateResult = await productRepository.updateMany({
            where: { id: product.id, status: "PENDING" },
            data: { status },
          });
    
          if (updateResult.count !== 1) {
            const currentProduct = await productRepository.findUnique({
              where: { id: req.params.id },
              select: { id: true },
            });
    
            if (!currentProduct) {
              return res.status(404).json({
                status: "ERROR",
                message: "Produk tidak ditemukan",
              });
            }
    
            return res.status(409).json({
              status: "ERROR",
              message: "Produk ini sudah diproses",
            });
          }
    
          const updatedProduct = await productRepository.findUnique({
            where: { id: product.id },
          });
    
          return res.json({
            status: "OK",
            message:
              status === "APPROVED"
                ? "Produk berhasil disetujui"
                : "Produk berhasil ditolak",
            data: updatedProduct,
          });
        } catch (error) {
          console.error("Error mengubah status produk:", error);
    
          return res.status(500).json({
            status: "ERROR",
            message: "Gagal mengubah status produk",
          });
        }
      }
  };
}


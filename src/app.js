import express from "express";
import cors from "cors";
import prisma from "./prisma.js";
import authRouter from "./auth.js";
import { authenticateToken, authorizeRoles } from "./middleware/auth.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

const app = express();

const uploadDir = path.join(process.cwd(), "uploads", "payment-proofs");

fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`;
    cb(null, uniqueName);
  },
});

const uploadPaymentProof = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.mimetype)) {
      return cb(
        new Error("Bukti pembayaran harus berupa gambar JPG, PNG, atau WebP"),
      );
    }

    cb(null, true);
  },
});

function removeUploadedProof(filePath) {
  if (!filePath) return;

  fs.unlink(filePath, (error) => {
    if (error && error.code !== "ENOENT") {
      console.error("Gagal menghapus file bukti pembayaran:", error);
    }
  });
}

async function hasValidImageSignature(file) {
  const allowedExtensions = {
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"],
  };
  const extension = path.extname(file.originalname).toLowerCase();

  if (!allowedExtensions[file.mimetype]?.includes(extension)) return false;

  const handle = await fs.promises.open(file.path, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const bytes = header.subarray(0, bytesRead);

    if (file.mimetype === "image/jpeg") {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (file.mimetype === "image/png") {
      return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (file.mimetype === "image/webp") {
      return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    }
    return false;
  } finally {
    await handle.close();
  }
}

async function removeOldProofIfUnused(proofFilename) {
  if (
    typeof proofFilename !== "string" ||
    !proofFilename ||
    path.basename(proofFilename) !== proofFilename
  ) {
    return;
  }

  try {
    const paymentReference = await prisma.payment.findFirst({
      where: { proofImagePath: proofFilename },
      select: { id: true },
    });

    if (paymentReference) return;

    const filePath = path.resolve(uploadDir, proofFilename);
    if (path.dirname(filePath) !== path.resolve(uploadDir)) return;

    removeUploadedProof(filePath);
  } catch (error) {
    console.error("Gagal memeriksa file bukti pembayaran lama:", error);
  }
}

app.use(cors());
app.use(express.json());

app.use("/api/auth", authRouter);

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to TANAMIN API!",
    status: "success",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    app: "TANAMIN",
    status: "OK",
    message: "Backend berjalan dengan baik",
  });
});

app.get("/api/db-check", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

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
});

app.get("/api/products", async (req, res) => {
  try {
    const products = await prisma.product.findMany({
      where: { status: "APPROVED" },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      status: "OK",
      message: "Berhasil mengambil data produk",
      data: products,
    });
  } catch (error) {
    console.error("Error mengambil produk:", error);

    return res.status(500).json({
      status: "ERROR",
      message: "Gagal mengambil data produk",
    });
  }
});

app.get("/api/products/:id", async (req, res) => {
  try {
    const product = await prisma.product.findFirst({
      where: {
        id: req.params.id,
        status: "APPROVED",
      },
    });

    if (!product) {
      return res.status(404).json({
        status: "ERROR",
        message: "Produk tidak ditemukan",
      });
    }

    return res.json({
      status: "OK",
      data: product,
    });
  } catch (error) {
    console.error("Error mengambil detail produk:", error);

    return res.status(500).json({
      status: "ERROR",
      message: "Gagal mengambil detail produk",
    });
  }
});

app.post(
  "/api/products",
  authenticateToken,
  authorizeRoles("FARMER"),
  async (req, res) => {
    try {
      const { name, description, price, stock, type, estimatedHarvest } =
        req.body;

      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof description !== "string" ||
        !description.trim() ||
        price === undefined ||
        price === null ||
        stock === undefined ||
        stock === null ||
        !type
      ) {
        return res.status(400).json({
          status: "ERROR",
          message: "Data produk belum lengkap",
        });
      }

      const numericPrice = Number(price);

      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({
          status: "ERROR",
          message: "Harga harus berupa angka lebih dari 0",
        });
      }

      const numericStock = Number(stock);

      if (
        (typeof stock !== "number" && typeof stock !== "string") ||
        (typeof stock === "string" && !stock.trim()) ||
        !Number.isInteger(numericStock) ||
        numericStock < 0
      ) {
        return res.status(400).json({
          status: "ERROR",
          message: "Stok harus berupa bilangan bulat minimal 0",
        });
      }

      if (!["READY_STOCK", "PRE_ORDER"].includes(type)) {
        return res.status(400).json({
          status: "ERROR",
          message: "Tipe produk tidak valid",
        });
      }

      let harvestDate = null;

      if (
        estimatedHarvest !== undefined &&
        estimatedHarvest !== null &&
        estimatedHarvest !== ""
      ) {
        harvestDate = new Date(estimatedHarvest);

        if (Number.isNaN(harvestDate.getTime())) {
          return res.status(400).json({
            status: "ERROR",
            message: "Tanggal panen tidak valid",
          });
        }
      }

      const farmer = await prisma.farmerProfile.findUnique({
        where: { userId: req.user.userId },
      });

      if (!farmer) {
        return res.status(404).json({
          status: "ERROR",
          message: "Profil petani tidak ditemukan",
        });
      }

      if (farmer.status !== "APPROVED") {
        return res.status(403).json({
          status: "ERROR",
          message: "Profil petani belum disetujui admin",
        });
      }

      const product = await prisma.product.create({
        data: {
          farmerId: farmer.id,
          name: name.trim(),
          description: description.trim(),
          price: numericPrice,
          stock: numericStock,
          type,
          estimatedHarvest: harvestDate,
        },
      });

      return res.status(201).json({
        status: "OK",
        message: "Produk berhasil ditambahkan dan menunggu persetujuan admin",
        data: product,
      });
    } catch (error) {
      console.error("Error menambahkan produk:", error);

      return res.status(500).json({
        status: "ERROR",
        message: "Gagal menambahkan produk",
      });
    }
  },
);

app.patch(
  "/api/farmer/products/:id/stock",
  authenticateToken,
  authorizeRoles("FARMER"),
  async (req, res) => {
    try {
      const { stock } = req.body;
      const numericStock = Number(stock);

      if (
        (typeof stock !== "number" && typeof stock !== "string") ||
        (typeof stock === "string" && !stock.trim()) ||
        !Number.isInteger(numericStock) ||
        numericStock < 0
      ) {
        return res.status(400).json({
          status: "ERROR",
          message: "Stok harus berupa bilangan bulat minimal 0",
        });
      }

      const farmer = await prisma.farmerProfile.findUnique({
        where: { userId: req.user.userId },
      });

      if (!farmer || farmer.status !== "APPROVED") {
        return res.status(403).json({
          status: "ERROR",
          message: "Profil petani tidak ditemukan atau belum disetujui",
        });
      }

      const result = await prisma.product.updateMany({
        where: {
          id: req.params.id,
          farmerId: farmer.id,
        },
        data: {
          stock: numericStock,
        },
      });

      if (result.count !== 1) {
        return res.status(404).json({
          status: "ERROR",
          message: "Produk tidak ditemukan atau bukan milik Anda",
        });
      }

      const updatedProduct = await prisma.product.findUnique({
        where: { id: req.params.id },
      });

      return res.json({
        status: "OK",
        message: "Stok produk berhasil diperbarui",
        data: updatedProduct,
      });
    } catch (error) {
      console.error("Error memperbarui stok:", error);

      return res.status(500).json({
        status: "ERROR",
        message: "Gagal memperbarui stok produk",
      });
    }
  },
);

app.get("/api/auth/me", authenticateToken, (req, res) => {
  return res.json({
    status: "OK",
    message: "Token valid",
    data: {
      userId: req.user.userId,
      role: req.user.role,
    },
  });
});

app.get(
  "/api/admin/test",
  authenticateToken,
  authorizeRoles("ADMIN"),
  (req, res) => {
    return res.json({
      status: "OK",
      message: "Akses admin berhasil",
    });
  },
);

app.get(
  "/api/admin/farmers/pending",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const farmers = await prisma.farmerProfile.findMany({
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
);

app.patch(
  "/api/admin/farmers/:id/status",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!["APPROVED", "REJECTED"].includes(status)) {
        return res.status(400).json({
          status: "ERROR",
          message: "Status hanya boleh APPROVED atau REJECTED",
        });
      }

      const farmer = await prisma.farmerProfile.findUnique({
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

      const updateResult = await prisma.farmerProfile.updateMany({
        where: { id: farmer.id, status: "PENDING" },
        data: { status },
      });

      if (updateResult.count !== 1) {
        const currentFarmer = await prisma.farmerProfile.findUnique({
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

      const updatedFarmer = await prisma.farmerProfile.findUnique({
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
);

app.get(
  "/api/admin/products/pending",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const products = await prisma.product.findMany({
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
);

app.get(
  "/api/admin/products/stock",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const products = await prisma.product.findMany({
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
);

app.get(
  "/api/admin/payments/pending",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const payments = await prisma.payment.findMany({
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
);

app.get(
  "/api/admin/payments/:id/proof",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const payment = await prisma.payment.findUnique({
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
);

app.patch(
  "/api/admin/payments/:id/status",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const { status, rejectionReason } = req.body ?? {};

      if (!["APPROVED", "REJECTED"].includes(status)) {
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

      const payment = await prisma.payment.findUnique({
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

      const updatedPayment = await prisma.$transaction(async (tx) => {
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
);

app.patch(
  "/api/admin/products/:id/status",
  authenticateToken,
  authorizeRoles("ADMIN"),
  async (req, res) => {
    try {
      const { status } = req.body;

      if (!["APPROVED", "REJECTED"].includes(status)) {
        return res.status(400).json({
          status: "ERROR",
          message: "Status hanya boleh APPROVED atau REJECTED",
        });
      }

      const product = await prisma.product.findUnique({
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

      const updateResult = await prisma.product.updateMany({
        where: { id: product.id, status: "PENDING" },
        data: { status },
      });

      if (updateResult.count !== 1) {
        const currentProduct = await prisma.product.findUnique({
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

      const updatedProduct = await prisma.product.findUnique({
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
  },
);

app.post(
  "/api/orders",
  authenticateToken,
  authorizeRoles("CUSTOMER"),
  async (req, res) => {
    try {
      const { items } = req.body;
      const fulfillmentMethod = req.body.fulfillmentMethod === "DELIVERY"
        ? "DELIVERY"
        : "SELF_PICKUP";
      const shippingAddress =
        typeof req.body.shippingAddress === "string"
          ? req.body.shippingAddress.trim()
          : "";
      const rawServiceFee = req.body.serviceFee;
      const rawShippingFee = req.body.shippingFee;
      const validServiceFee =
        rawServiceFee === undefined ||
        rawServiceFee === null ||
        rawServiceFee === ""
          ? 0
          : Number(rawServiceFee);
      const validShippingFee =
        rawShippingFee === undefined ||
        rawShippingFee === null ||
        rawShippingFee === ""
          ? 0
          : Number(rawShippingFee);

      if (
        !Number.isFinite(validServiceFee) ||
        validServiceFee < 0 ||
        !Number.isFinite(validShippingFee) ||
        validShippingFee < 0
      ) {
        return res.status(400).json({
          status: "ERROR",
          message: "Biaya layanan dan biaya ongkir harus berupa angka minimal 0",
        });
      }

      if (fulfillmentMethod === "DELIVERY" && !shippingAddress) {
        return res.status(400).json({
          status: "ERROR",
          message: "Alamat pengantaran wajib diisi",
        });
      }

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          status: "ERROR",
          message: "Pesanan harus memiliki minimal satu produk",
        });
      }

      const productIds = new Set();

      for (const item of items) {
        if (
          !item ||
          typeof item.productId !== "string" ||
          !item.productId.trim() ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0
        ) {
          return res.status(400).json({
            status: "ERROR",
            message: "ID produk atau jumlah pesanan tidak valid",
          });
        }

        if (productIds.has(item.productId)) {
          return res.status(400).json({
            status: "ERROR",
            message: "Produk yang sama tidak boleh dicantumkan dua kali",
          });
        }

        productIds.add(item.productId);
      }

      const order = await prisma.$transaction(async (tx) => {
        let totalCents = 0;
        const orderItems = [];

        for (const item of items) {
          const product = await tx.product.findFirst({
            where: {
              id: item.productId,
              status: "APPROVED",
            },
          });

          if (!product) {
            const error = new Error(
              "Produk tidak ditemukan atau belum disetujui",
            );
            error.statusCode = 404;
            throw error;
          }

          const stockUpdate = await tx.product.updateMany({
            where: {
              id: product.id,
              status: "APPROVED",
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
            },
          });

          if (stockUpdate.count !== 1) {
            const error = new Error(
              `Stok produk "${product.name}" tidak mencukupi`,
            );
            error.statusCode = 409;
            throw error;
          }

          const priceCents = Math.round(Number(product.price) * 100);
          const subtotalCents = priceCents * item.quantity;

          totalCents += subtotalCents;

          orderItems.push({
            productId: product.id,
            quantity: item.quantity,
            price: (priceCents / 100).toFixed(2),
            subtotal: (subtotalCents / 100).toFixed(2),
          });
        }

        const serviceFeeCents = Math.round(validServiceFee * 100);
        const shippingFeeCents = Math.round(validShippingFee * 100);
        const grandTotalCents = totalCents + serviceFeeCents + shippingFeeCents;

        return tx.order.create({
          data: {
            customerId: req.user.userId,
            totalAmount: (grandTotalCents / 100).toFixed(2),
            fulfillmentMethod,
            shippingAddress: shippingAddress || null,
            pickupSchedule:
              typeof req.body.pickupSchedule === "string"
                ? req.body.pickupSchedule.trim().slice(0, 100)
                : null,
            items: {
              create: orderItems,
            },
          },
          include: {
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
        });
      });

      const responseSubtotal = Number(
        (order.items || [])
          .reduce((sum, item) => sum + Number(item.subtotal || 0), 0)
          .toFixed(2),
      );

      return res.status(201).json({
        status: "OK",
        message: "Pesanan berhasil dibuat",
        data: {
          ...order,
          fulfillmentMethod,
          shippingAddress,
          subtotal: responseSubtotal,
          serviceFee: Number(validServiceFee.toFixed(2)),
          shippingFee: Number(validShippingFee.toFixed(2)),
        },
      });
    } catch (error) {
      if (error.statusCode) {
        return res.status(error.statusCode).json({
          status: "ERROR",
          message: error.message,
        });
      }

      console.error("Error membuat pesanan:", error);

      return res.status(500).json({
        status: "ERROR",
        message: "Gagal membuat pesanan",
      });
    }
  },
);

app.get(
  "/api/orders/:orderId/farmer-update",
  authenticateToken,
  authorizeRoles("FARMER"),
  async (req, res) => {
    try {
      const order = await prisma.order.findFirst({
        where: {
          id: req.params.orderId,
          items: { some: { product: { farmer: { userId: req.user.userId } } } },
        },
        select: { farmerUpdates: true, pickupSchedule: true },
      });
      if (!order) {
        return res.status(404).json({ status: "ERROR", message: "Pesanan tidak ditemukan" });
      }
      const updates = Array.isArray(order.farmerUpdates) ? order.farmerUpdates : [];
      const update = updates.find((entry) => entry?.farmerUserId === req.user.userId) || null;
      return res.json({
        status: "OK",
        data: update ? { ...update, pickupSchedule: update.pickupSchedule || order.pickupSchedule || "" } : { pickupSchedule: order.pickupSchedule || "" },
      });
    } catch (error) {
      console.error("Error mengambil update pengantaran:", error);
      return res.status(500).json({ status: "ERROR", message: "Gagal mengambil update pesanan" });
    }
  },
);

app.patch(
  "/api/orders/:orderId/farmer-update",
  authenticateToken,
  authorizeRoles("FARMER"),
  async (req, res) => {
    try {
      const { deliveryStatus, courierInfo, estimatedArrival, pickupSchedule, report } = req.body || {};
      if (deliveryStatus !== undefined && !["PREPARING", "ON_THE_WAY", "ARRIVED"].includes(deliveryStatus)) {
        return res.status(400).json({ status: "ERROR", message: "Status pengantaran tidak valid" });
      }
      if (report !== undefined && (!report || typeof report !== "object" || typeof report.note !== "string")) {
        return res.status(400).json({ status: "ERROR", message: "Laporan petani tidak valid" });
      }
      const order = await prisma.order.findFirst({
        where: {
          id: req.params.orderId,
          items: { some: { product: { farmer: { userId: req.user.userId } } } },
        },
        select: { id: true, farmerUpdates: true, payment: { select: { status: true } } },
      });
      if (!order) {
        return res.status(404).json({ status: "ERROR", message: "Pesanan tidak ditemukan" });
      }
      if (order.payment?.status !== "APPROVED") {
        return res.status(403).json({ status: "ERROR", message: "Pesanan belum terverifikasi untuk diperbarui" });
      }
      const updates = Array.isArray(order.farmerUpdates) ? [...order.farmerUpdates] : [];
      const index = updates.findIndex((entry) => entry?.farmerUserId === req.user.userId);
      const previous = index >= 0 ? updates[index] : { farmerUserId: req.user.userId, reports: [] };
      const reports = Array.isArray(previous.reports) ? [...previous.reports] : [];
      if (report !== undefined) {
        reports.unshift({
          id: typeof report.id === "string" ? report.id.slice(0, 80) : `report-${Date.now()}`,
          condition: typeof report.condition === "string" ? report.condition.slice(0, 100) : "",
          percentage: Number.isFinite(Number(report.percentage)) ? Math.max(0, Math.min(100, Number(report.percentage))) : null,
          note: report.note.trim().slice(0, 5000),
          createdAt: typeof report.createdAt === "string" ? report.createdAt : new Date().toISOString(),
        });
      }
      const next = {
        ...previous,
        farmerUserId: req.user.userId,
        deliveryStatus: deliveryStatus ?? previous.deliveryStatus ?? "PREPARING",
        courierInfo: typeof courierInfo === "string" ? courierInfo.trim().slice(0, 200) : previous.courierInfo || "",
        estimatedArrival: typeof estimatedArrival === "string" ? estimatedArrival.trim().slice(0, 100) : previous.estimatedArrival || "",
        pickupSchedule: typeof pickupSchedule === "string" ? pickupSchedule.trim().slice(0, 100) : previous.pickupSchedule || "",
        reports,
        updatedAt: new Date().toISOString(),
      };
      if (index >= 0) updates[index] = next;
      else updates.push(next);
      await prisma.order.update({
        where: { id: order.id },
        data: {
          farmerUpdates: updates,
          ...(typeof pickupSchedule === "string"
            ? { pickupSchedule: pickupSchedule.trim().slice(0, 100) || null }
            : {}),
        },
      });
      return res.json({ status: "OK", message: "Update pesanan berhasil disimpan", data: next });
    } catch (error) {
      console.error("Error menyimpan update pesanan petani:", error);
      return res.status(500).json({ status: "ERROR", message: "Gagal menyimpan update pesanan" });
    }
  },
);

app.get(
  "/api/orders/my-orders",
  authenticateToken,
  authorizeRoles("CUSTOMER"),
  async (req, res) => {
    try {
      const orders = await prisma.order.findMany({
        where: {
          customerId: req.user.userId,
        },
        include: {
          payment: {
            select: {
              id: true,
              amount: true,
              status: true,
              rejectionReason: true,
              verifiedAt: true,
              updatedAt: true,
            },
          },
          items: {
            include: {
              product: {
                include: {
                  farmer: {
                    select: { userId: true, farmName: true, location: true },
                  },
                },
              },
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      return res.json({
        status: "OK",
        message: "Berhasil mengambil riwayat pesanan",
        data: orders,
      });
    } catch (error) {
      console.error("Error mengambil riwayat pesanan:", error);

      return res.status(500).json({
        status: "ERROR",
        message: "Gagal mengambil riwayat pesanan",
      });
    }
  },
);

app.post(
  "/api/orders/:orderId/payment",
  authenticateToken,
  authorizeRoles("CUSTOMER"),
  (req, res, next) => {
    uploadPaymentProof.single("proof")(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          status: "ERROR",
          message: error.message || "Gagal mengunggah bukti pembayaran",
        });
      }

      if (req.file) {
        hasValidImageSignature(req.file)
          .then((isValid) => {
            if (!isValid) {
              removeUploadedProof(req.file.path);
              return res.status(400).json({
                status: "ERROR",
                message: "Bukti pembayaran harus berupa gambar JPG, PNG, atau WebP yang valid",
              });
            }
            next();
          })
          .catch((validationError) => {
            removeUploadedProof(req.file.path);
            console.error("Gagal memvalidasi gambar bukti pembayaran:", validationError);
            return res.status(400).json({
              status: "ERROR",
              message: "Gagal memvalidasi file bukti pembayaran",
            });
          });
        return;
      }

      next();
    });
  },
  async (req, res) => {
    let uploadedFilePath = null;

    try {
      if (!req.file) {
        return res.status(400).json({
          status: "ERROR",
          message: "Gambar bukti transfer wajib diunggah",
        });
      }

      uploadedFilePath = req.file.path;

      const order = await prisma.order.findFirst({
        where: {
          id: req.params.orderId,
          customerId: req.user.userId,
        },
        include: {
          payment: true,
        },
      });

      if (!order) {
        removeUploadedProof(uploadedFilePath);
        return res.status(404).json({
          status: "ERROR",
          message: "Pesanan tidak ditemukan",
        });
      }

      if (order.status === "CANCELLED") {
        removeUploadedProof(uploadedFilePath);
        return res.status(400).json({
          status: "ERROR",
          message: "Pesanan yang dibatalkan tidak dapat dibayar",
        });
      }

      if (order.payment?.status === "APPROVED") {
        removeUploadedProof(uploadedFilePath);
        return res.status(409).json({
          status: "ERROR",
          message: "Pembayaran pesanan ini sudah disetujui",
        });
      }

      const { payment, previousProofPath } = await prisma.$transaction(async (tx) => {
        const lockedPayments = await tx.$queryRaw`
          SELECT "id", "status", "proofImagePath"
          FROM "Payment"
          WHERE "orderId" = ${order.id}
          FOR UPDATE
        `;
        const currentPayment = lockedPayments[0];

        if (currentPayment) {
          if (!["PENDING", "REJECTED"].includes(currentPayment.status)) {
            const error = new Error("Pembayaran pesanan ini sudah disetujui");
            error.statusCode = 409;
            throw error;
          }

          const updatedPayment = await tx.payment.update({
            where: { id: currentPayment.id },
            data: {
              proofImagePath: req.file.filename,
              status: "PENDING",
              rejectionReason: null,
              verifiedAt: null,
            },
          });

          return {
            payment: updatedPayment,
            previousProofPath: currentPayment.proofImagePath,
          };
        }

        const newPayment = await tx.payment.create({
          data: {
            orderId: order.id,
            amount: order.totalAmount,
            proofImagePath: req.file.filename,
          },
        });

        return { payment: newPayment, previousProofPath: null };
      });

      uploadedFilePath = null;

      if (previousProofPath && previousProofPath !== payment.proofImagePath) {
        await removeOldProofIfUnused(previousProofPath);
      }

      return res.status(201).json({
        status: "OK",
        message: "Bukti pembayaran berhasil dikirim",
        data: {
          id: payment.id,
          orderId: payment.orderId,
          amount: payment.amount,
          status: payment.status,
          proofImagePath: payment.proofImagePath,
        },
      });
    } catch (error) {
      if (uploadedFilePath) {
        fs.unlink(uploadedFilePath, () => {});
      }

      if (error.statusCode === 409) {
        return res.status(409).json({
          status: "ERROR",
          message: error.message,
        });
      }

      console.error("Error mengunggah bukti pembayaran:", error);

      return res.status(500).json({
        status: "ERROR",
        message: "Gagal menyimpan bukti pembayaran",
      });
    }
  },
);

export default app;

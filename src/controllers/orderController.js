import fs from "fs";

export function createOrderController(dependencies) {
  const { databaseRepository, orderRepository, paymentProofService, orderService } = dependencies;
  const { uploadDir, uploadPaymentProof, removeUploadedProof, hasValidImageSignature, removeOldProofIfUnused } = paymentProofService;
  return {
    createOrder: async (req, res) => {
        try {
          const { items } = req.body;
          const fulfillmentMethod = orderService.normalizeFulfillmentMethod(req.body.fulfillmentMethod);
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
    
          const order = await databaseRepository.transaction(async (tx) => {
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
    
              const priceCents = orderService.calculateCents(product.price);
              const subtotalCents = priceCents * item.quantity;
    
              totalCents += subtotalCents;
    
              orderItems.push({
                productId: product.id,
                quantity: item.quantity,
                price: (priceCents / 100).toFixed(2),
                subtotal: (subtotalCents / 100).toFixed(2),
              });
            }
    
            const serviceFeeCents = orderService.calculateCents(validServiceFee);
            const shippingFeeCents = orderService.calculateCents(validShippingFee);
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
    getFarmerOrderUpdate: async (req, res) => {
        try {
          const order = await orderRepository.findFirst({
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
    updateFarmerOrder: async (req, res) => {
        try {
          const { deliveryStatus, courierInfo, estimatedArrival, pickupSchedule, report } = req.body || {};
          if (deliveryStatus !== undefined && !orderService.isValidDeliveryStatus(deliveryStatus)) {
            return res.status(400).json({ status: "ERROR", message: "Status pengantaran tidak valid" });
          }
          if (report !== undefined && (!report || typeof report !== "object" || typeof report.note !== "string")) {
            return res.status(400).json({ status: "ERROR", message: "Laporan petani tidak valid" });
          }
          const order = await orderRepository.findFirst({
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
          const next = orderService.mergeFarmerUpdate(
            previous,
            { deliveryStatus, courierInfo, estimatedArrival, pickupSchedule, report },
            req.user.userId,
          );
          if (index >= 0) updates[index] = next;
          else updates.push(next);
          await orderRepository.update({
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
    listCustomerOrders: async (req, res) => {
        try {
          const orders = await orderRepository.findMany({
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
    parsePaymentUpload: (req, res, next) => {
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
    uploadPaymentProof: async (req, res) => {
        let uploadedFilePath = null;
    
        try {
          if (!req.file) {
            return res.status(400).json({
              status: "ERROR",
              message: "Gambar bukti transfer wajib diunggah",
            });
          }
    
          uploadedFilePath = req.file.path;
    
          const order = await orderRepository.findFirst({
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
    
          const { payment, previousProofPath } = await databaseRepository.transaction(async (tx) => {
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
      }
  };
}

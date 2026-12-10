export function createFarmerController(dependencies) {
  const { productRepository, farmerRepository, paymentRepository } = dependencies;

  return {
    updateProductStock: async (req, res) => {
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
    
          const farmer = await farmerRepository.findUnique({
            where: { userId: req.user.userId },
          });
    
          if (!farmer || farmer.status !== "APPROVED") {
            return res.status(403).json({
              status: "ERROR",
              message: "Profil petani tidak ditemukan atau belum disetujui",
            });
          }
    
          const result = await productRepository.updateMany({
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
    
          const updatedProduct = await productRepository.findUnique({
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
      }
  };
}

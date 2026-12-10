export function createProductController(dependencies) {
  const { productRepository, farmerRepository, productService } = dependencies;

  return {
    listApprovedProducts: async (req, res) => {
      try {
        const products = await productRepository.findMany({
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
    },
    getApprovedProduct: async (req, res) => {
      try {
        const product = await productRepository.findFirst({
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
    },
    createProduct: async (req, res) => {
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
    
          if (!productService.isValidType(type)) {
            return res.status(400).json({
              status: "ERROR",
              message: "Tipe produk tidak valid",
            });
          }
    
          const harvestResult = productService.parseHarvestDate(estimatedHarvest);
          if (!harvestResult.valid) {
            return res.status(400).json({
              status: "ERROR",
              message: "Tanggal panen tidak valid",
            });
          }
          const harvestDate = harvestResult.date;
    
          const farmer = await farmerRepository.findUnique({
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
    
          const product = await productRepository.create({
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
      }
  };
}

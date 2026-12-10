import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

export function createPaymentProofService({ paymentRepository, workingDirectory = process.cwd() }) {
  const uploadDir = path.join(workingDirectory, "uploads", "payment-proofs");
  fs.mkdirSync(uploadDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadDir),
    filename: (_req, file, callback) => {
      const uniqueName = `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`;
      callback(null, uniqueName);
    },
  });

  const uploadPaymentProof = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!allowedTypes.includes(file.mimetype)) {
        return callback(new Error("Bukti pembayaran harus berupa gambar JPG, PNG, atau WebP"));
      }
      callback(null, true);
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
    if (typeof proofFilename !== "string" || !proofFilename || path.basename(proofFilename) !== proofFilename) return;
    try {
      const paymentReference = await paymentRepository.findFirst({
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

  return Object.freeze({
    uploadDir,
    uploadPaymentProof,
    removeUploadedProof,
    hasValidImageSignature,
    removeOldProofIfUnused,
  });
}

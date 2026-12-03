import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "./prisma.js";

const router = express.Router();

router.post("/register", async (req, res) => {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({
        status: "ERROR",
        message: "Data registrasi tidak valid",
      });
    }

    const { name, email, password, role, farmName, location } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        status: "ERROR",
        message: "Nama, email, dan password wajib diisi",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        status: "ERROR",
        message: "Format email tidak valid",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        status: "ERROR",
        message: "Password minimal 8 karakter",
      });
    }

    const selectedRole = role || "CUSTOMER";

    if (!["CUSTOMER", "FARMER"].includes(selectedRole)) {
      return res.status(400).json({
        status: "ERROR",
        message: "Role hanya boleh CUSTOMER atau FARMER",
      });
    }

    if (
      selectedRole === "FARMER" &&
      (typeof farmName !== "string" ||
        !farmName.trim() ||
        typeof location !== "string" ||
        !location.trim())
    ) {
      return res.status(400).json({
        status: "ERROR",
        message: "Nama usaha tani dan lokasi wajib diisi untuk petani",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        status: "ERROR",
        message: "Email sudah terdaftar",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          password: hashedPassword,
          role: selectedRole,
        },
      });

      if (selectedRole === "FARMER") {
        await tx.farmerProfile.create({
          data: {
            userId: newUser.id,
            farmName: farmName.trim(),
            location: location.trim(),
          },
        });
      }

      return newUser;
    });

    return res.status(201).json({
      status: "OK",
      message:
        selectedRole === "FARMER"
          ? "Registrasi berhasil. Akun petani menunggu persetujuan admin."
          : "Registrasi berhasil",
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Error registrasi:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        status: "ERROR",
        message: "Email sudah terdaftar",
      });
    }

    return res.status(500).json({
      status: "ERROR",
      message: "Registrasi gagal",
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password, role } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        status: "ERROR",
        message: "Email dan password wajib diisi",
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (!user) {
      return res.status(401).json({
        status: "ERROR",
        message: "Email atau password salah",
      });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({
        status: "ERROR",
        message: "Email atau password salah",
      });
    }

    if (
      typeof role === "string" &&
      ["CUSTOMER", "FARMER"].includes(role) &&
      user.role !== "ADMIN" &&
      user.role !== role
    ) {
      return res.status(403).json({
        status: "ERROR",
        code: "ROLE_MISMATCH",
        actualRole: user.role,
        message:
          role === "CUSTOMER"
            ? 'Akun ini terdaftar sebagai Petani / Mitra. Silakan masuk melalui tab "Petani / Mitra".'
            : 'Akun ini terdaftar sebagai Pembeli. Silakan masuk melalui tab "Pembeli".',
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET belum diatur");
      return res.status(500).json({
        status: "ERROR",
        message: "Konfigurasi autentikasi belum siap",
      });
    }

    const token = jwt.sign(
      {
        userId: user.id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    return res.json({
      status: "OK",
      message: "Login berhasil",
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        token,
      },
    });
  } catch (error) {
    console.error("Error login:", error);
    return res.status(500).json({
      status: "ERROR",
      message: "Login gagal",
    });
  }
});

export default router;

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export function createAuthService({ authRepository, passwordHasher = bcrypt, tokenSigner = jwt }) {
  async function register(body) {
    try {
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { statusCode: 400, body: { status: "ERROR", message: "Data registrasi tidak valid" } };
      }
      const { name, email, password, role, farmName, location } = body;
      if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
        return { statusCode: 400, body: { status: "ERROR", message: "Nama, email, dan password wajib diisi" } };
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return { statusCode: 400, body: { status: "ERROR", message: "Format email tidak valid" } };
      }
      if (password.length < 8) {
        return { statusCode: 400, body: { status: "ERROR", message: "Password minimal 8 karakter" } };
      }
      const selectedRole = role || "CUSTOMER";
      if (!["CUSTOMER", "FARMER"].includes(selectedRole)) {
        return { statusCode: 400, body: { status: "ERROR", message: "Role hanya boleh CUSTOMER atau FARMER" } };
      }
      if (selectedRole === "FARMER" && (typeof farmName !== "string" || !farmName.trim() || typeof location !== "string" || !location.trim())) {
        return { statusCode: 400, body: { status: "ERROR", message: "Nama usaha tani dan lokasi wajib diisi untuk petani" } };
      }
      if (await authRepository.findUserByEmail(normalizedEmail)) {
        return { statusCode: 409, body: { status: "ERROR", message: "Email sudah terdaftar" } };
      }
      const hashedPassword = await passwordHasher.hash(password, 12);
      const user = await authRepository.createUserWithFarmerProfile(
        { name: name.trim(), email: normalizedEmail, password: hashedPassword, role: selectedRole },
        selectedRole === "FARMER" ? { farmName: farmName.trim(), location: location.trim() } : null,
      );
      return {
        statusCode: 201,
        body: {
          status: "OK",
          message: selectedRole === "FARMER" ? "Registrasi berhasil. Akun petani menunggu persetujuan admin." : "Registrasi berhasil",
          data: { id: user.id, name: user.name, email: user.email, role: user.role },
        },
      };
    } catch (error) {
      console.error("Error registrasi:", error);
      if (error.code === "P2002") {
        return { statusCode: 409, body: { status: "ERROR", message: "Email sudah terdaftar" } };
      }
      return { statusCode: 500, body: { status: "ERROR", message: "Registrasi gagal" } };
    }
  }

  async function login(body) {
    try {
      const { email, password, role } = body;
      if (!email || !password) {
        return { statusCode: 400, body: { status: "ERROR", message: "Email dan password wajib diisi" } };
      }
      const user = await authRepository.findUserByEmail(email.trim().toLowerCase());
      if (!user || !(await passwordHasher.compare(password, user.password))) {
        return { statusCode: 401, body: { status: "ERROR", message: "Email atau password salah" } };
      }
      if (typeof role === "string" && ["CUSTOMER", "FARMER"].includes(role) && user.role !== "ADMIN" && user.role !== role) {
        return {
          statusCode: 403,
          body: {
            status: "ERROR",
            code: "ROLE_MISMATCH",
            actualRole: user.role,
            message: role === "CUSTOMER"
              ? 'Akun ini terdaftar sebagai Petani / Mitra. Silakan masuk melalui tab "Petani / Mitra".'
              : 'Akun ini terdaftar sebagai Pembeli. Silakan masuk melalui tab "Pembeli".',
          },
        };
      }
      if (!process.env.JWT_SECRET) {
        console.error("JWT_SECRET belum diatur");
        return { statusCode: 500, body: { status: "ERROR", message: "Konfigurasi autentikasi belum siap" } };
      }
      const token = tokenSigner.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1d" });
      return {
        statusCode: 200,
        body: { status: "OK", message: "Login berhasil", data: { id: user.id, name: user.name, email: user.email, role: user.role, token } },
      };
    } catch (error) {
      console.error("Error login:", error);
      return { statusCode: 500, body: { status: "ERROR", message: "Login gagal" } };
    }
  }

  return Object.freeze({ register, login });
}

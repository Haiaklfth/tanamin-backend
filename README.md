# 🌱 TANAMIN — Backend API

**TANAMIN** adalah aplikasi marketplace pertanian yang menghubungkan petani dengan konsumen. Platform ini bertujuan mempermudah petani dalam memasarkan hasil pertanian dan membantu konsumen mendapatkan produk pertanian secara online.

Repository ini berisi kode backend TANAMIN yang menangani autentikasi, manajemen pengguna, produk, stok, pemesanan, dan pembayaran.

## 🚀 Tech Stack

Teknologi yang digunakan dalam pengembangan backend TANAMIN:

- **Runtime:** Node.js
- **Backend Framework:** Express.js
- **Database:** PostgreSQL
- **ORM:** Prisma ORM
- **Authentication:** JSON Web Token (JWT)
- **Password Hashing:** bcryptjs
- **API Testing:** Thunder Client

## 📁 Project Structure

```text
tanamin-backend/
│
├── prisma/
│   ├── migrations/
│   ├── create-admin.js
│   └── schema.prisma
│
├── src/
│   ├── middleware/
│   │   └── auth.js
│   ├── app.js
│   ├── auth.js
│   ├── prisma.js
│   └── server.js
│
├── uploads/
├── .env
├── .gitignore
├── nodemon.json
├── package.json
├── package-lock.json
└── prisma.config.ts
```

## ⚙️ Main Features

### 1. Authentication & Authorization
- Registrasi akun CUSTOMER dan FARMER.
- Login menggunakan email dan password.
- Password disimpan menggunakan bcrypt hashing.
- Autentikasi menggunakan JWT.
- Pembatasan akses berdasarkan role pengguna.

### 2. Farmer Management
- Registrasi akun petani.
- Persetujuan akun petani oleh admin.
- Pengelolaan profil petani.

### 3. Product Management
- Petani dapat menambahkan produk.
- Validasi akun petani sebelum menambahkan produk.
- Admin dapat menyetujui atau menolak produk.
- Menampilkan produk yang telah disetujui.

### 4. Stock Management
- Petani dapat memperbarui stok produknya secara langsung.
- Validasi jumlah stok agar tidak negatif.
- Petani hanya dapat memperbarui stok produk miliknya.
- Admin dapat memantau stok produk seluruh petani.
- Produk dengan stok habis tidak dapat dipesan.

### 5. Order Management
- Customer dapat membuat pesanan.
- Sistem menghitung total transaksi.
- Stok berkurang ketika pesanan berhasil dibuat.
- Validasi ketersediaan stok sebelum pemesanan.
- Customer dapat melihat riwayat pesanan.

### 6. Payment Management
- Customer dapat mengunggah bukti pembayaran.
- Admin dapat melihat bukti pembayaran.
- Admin dapat menyetujui atau menolak pembayaran.
- Sistem menyimpan status dan alasan penolakan pembayaran.

## 🛠️ Installation & Setup

### Prerequisites

Pastikan perangkat sudah memiliki:

- Node.js
- PostgreSQL
- npm
- Git

### 1. Clone Repository

```bash
git clone https://github.com/Haiaklfth/tanamin-backend.git
```

Masuk ke folder project:

```bash
cd tanamin-backend
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Configuration

Buat file `.env` di folder utama project.

Contoh konfigurasi:

```env
DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/tanamin_db?schema=public"

JWT_SECRET="YOUR_SECRET_KEY"

ADMIN_NAME="Administrator"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="YOUR_STRONG_PASSWORD"
```

Sesuaikan konfigurasi database dengan PostgreSQL lokal masing-masing.

**Penting:** Jangan pernah mengunggah file `.env` atau membagikan kredensial database dan JWT secret ke repository publik.

### 4. Database Migration

Jalankan perintah berikut untuk menerapkan migration yang sudah tersedia:

```bash
npx prisma migrate deploy
```

Generate Prisma Client:

```bash
npx prisma generate
```

### 5. Create Admin Account

Untuk menyiapkan akun administrator:

```bash
node prisma/create-admin.js
```

Pastikan konfigurasi `ADMIN_NAME`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` sudah tersedia di `.env`.

### 6. Run Development Server

```bash
npm run dev
```

Backend berjalan pada:

```text
http://localhost:3000
```

## 🔗 API Endpoints

Berikut beberapa endpoint utama backend TANAMIN:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Memeriksa status server |
| GET | `/api/db-check` | Memeriksa koneksi database |
| POST | `/api/auth/register` | Registrasi pengguna |
| POST | `/api/auth/login` | Login pengguna |
| GET | `/api/products` | Menampilkan produk |
| GET | `/api/products/:id` | Detail produk |
| POST | `/api/products` | Menambahkan produk |
| POST | `/api/orders` | Membuat pesanan |
| GET | `/api/orders/my-orders` | Riwayat pesanan |
| POST | `/api/orders/:orderId/payment` | Mengunggah bukti pembayaran |
| PATCH | `/api/farmer/products/:id/stock` | Memperbarui stok produk |
| GET | `/api/admin/products/stock` | Monitoring stok produk |

*Catatan: Akses endpoint tertentu memerlukan autentikasi JWT dan role yang sesuai.*

## 👥 User Roles

TANAMIN memiliki tiga jenis role pengguna:

| Role | Description |
|---|---|
| CUSTOMER | Melihat produk, melakukan pemesanan, dan mengunggah bukti pembayaran |
| FARMER | Mengelola produk dan memperbarui stok |
| ADMIN | Mengelola persetujuan petani, produk, pembayaran, dan monitoring stok |

## 🧪 API Testing

Pengujian API dilakukan menggunakan **Thunder Client**.

Pengujian mencakup:

- Registrasi dan login pengguna.
- Validasi autentikasi dan role.
- Persetujuan akun petani.
- Manajemen dan persetujuan produk.
- Pembaruan serta monitoring stok.
- Pembuatan pesanan.
- Pengurangan stok otomatis.
- Upload dan verifikasi pembayaran.

## 🤝 Collaboration

Project ini dikembangkan secara kolaboratif menggunakan Git dan GitHub.

Untuk berkontribusi:

1. Clone repository.
2. Buat branch baru untuk perubahan yang dikerjakan.
3. Lakukan perubahan kode.
4. Commit perubahan.
5. Push branch ke GitHub.
6. Buat Pull Request untuk proses review.

Contoh:

```bash
git checkout -b feature/nama-fitur
git add .
git commit -m "feat: add new feature"
git push origin feature/nama-fitur
```

## 🔒 Security Notes

- Jangan mengunggah `.env`.
- Jangan membagikan JWT secret.
- Jangan mengunggah bukti pembayaran atau file pribadi pengguna.
- Gunakan password yang kuat.
- Pastikan setiap endpoint memiliki validasi autentikasi dan otorisasi yang sesuai.

## 📌 Project Status

TANAMIN merupakan project pengembangan marketplace pertanian yang backend-nya dibangun menggunakan Node.js, Express.js, PostgreSQL, dan Prisma ORM.

Pengembangan fitur frontend dan integrasi sistem dilakukan secara bertahap.

---

**TANAMIN — Connecting Farmers to Consumers 🌱**

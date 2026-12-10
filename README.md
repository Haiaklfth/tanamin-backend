# TANAMIN

Platform marketplace pertanian B2C dan *contract farming* (**Titip Tanam**) yang menghubungkan petani mitra langsung dengan pembeli menggunakan sistem pembayaran *escrow* terverifikasi.

## Tech Stack & Arsitektur Deployment

* **Frontend:** React, Vite, Tailwind CSS, Leaflet (di-deploy di **Vercel**)
* **Backend:** Node.js, Express.js dengan arsitektur modular **SOLID** (di-deploy di **Azure App Service**)
* **Database:** PostgreSQL dengan Prisma ORM (di-host di **Neon Serverless Postgres**)

---

## Struktur Proyek

```text
tanamin-backend/
├── .github/workflows/       # Pipeline CI/CD otomatis ke Azure App Service
├── prisma/
│   ├── migrations/          # Riwayat migrasi skema database
│   ├── create-admin.js      # Script inisialisasi akun admin awal
│   └── schema.prisma        # Definisi model database Prisma
├── src/
│   ├── controllers/         # HTTP request/response handler per domain (Admin, Auth, Farmer, Order, Product, System)
│   ├── middleware/          # Autentikasi JWT & error handler terpusat
│   ├── repositories/        # Lapisan abstraksi akses database Prisma per domain
│   ├── routes/              # Definisi routing Express modular
│   ├── services/            # Logika bisnis, validasi, & kalkulasi escrow/pesanan
│   ├── app.js               # Konfigurasi middleware global & mounting router
│   ├── container.js         # Composition root (Dependency Injection)
│   └── server.js            # Entry point server HTTP
├── frontend/
│   ├── public/
│   ├── src/                 # Komponen & halaman React (Customer, Farmer, Admin)
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── uploads/                 # Penyimpanan sementara bukti pembayaran
└── package.json
```

---

## Penerapan Prinsip SOLID pada Backend

Arsitektur backend di dalam direktori `src/` dirancang mengikuti prinsip **SOLID** untuk memisahkan tanggung jawab dan mempermudah pemeliharaan:

1. **Single Responsibility Principle (SRP):** Setiap lapisan memiliki satu tugas spesifik—`routes/` hanya memetakan URL, `controllers/` menangani HTTP request/response, `services/` menjalankan aturan bisnis, dan `repositories/` mengurus kueri data.
2. **Open/Closed Principle (OCP):** Penambahan domain atau fitur baru dapat dilakukan dengan membuat modul controller, service, repository, dan route terpisah lalu mendaftarkannya di `container.js` tanpa memodifikasi logika inti pada `app.js`.
3. **Liskov Substitution Principle (LSP):** Setiap repository menyediakan kontrak operasi data yang konsisten per domain sehingga implementasinya dapat diganti tanpa merusak pemanggil di lapisan service.
4. **Interface Segregation Principle (ISP):** Controller, service, dan repository dipecah berdasarkan domain peran (`auth`, `product`, `order`, `farmer`, `admin`, `system`) agar tiap modul hanya bergantung pada operasi yang dibutuhkannya.
5. **Dependency Inversion Principle (DIP):** Seluruh dependensi dirangkai terpusat di `src/container.js` melalui *Dependency Injection*, sehingga lapisan service dan controller tidak terikat langsung pada instansiasi Prisma Client.

---

## Panduan Instalasi & Menjalankan Secara Lokal

### Prasyarat
* Node.js 18+
* PostgreSQL (lokal atau Neon)
* npm

### 1. Instalasi Dependensi
```bash
npm install
npm --prefix frontend install
```

### 2. Konfigurasi Environment
Buat file `.env` di root repositori (gunakan kredensial lokal Anda):
```env
PORT=3000
DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/tanamin_db?schema=public"
JWT_SECRET="YOUR_SECRET_KEY"
ADMIN_NAME="Administrator"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="YOUR_STRONG_PASSWORD"
```

Salin `frontend/.env.example` menjadi `frontend/.env`:
```env
VITE_API_URL=http://localhost:3000/api
```

### 3. Migrasi Database & Akun Admin
```bash
npx prisma migrate deploy
npx prisma generate
node prisma/create-admin.js
```

### 4. Menjalankan Aplikasi
* **Server Backend** (`http://localhost:3000`):
  ```bash
  npm run dev
  ```
* **Server Frontend** (`http://localhost:5173`):
  ```bash
  npm --prefix frontend run dev
  ```

---

## Endpoint API Utama

| Method | Endpoint | Akses | Keterangan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Cek status kesehatan server |
| `GET` | `/api/db-check` | Publik | Cek koneksi database PostgreSQL |
| `POST` | `/api/auth/register` | Publik | Registrasi akun Customer atau Farmer |
| `POST` | `/api/auth/login` | Publik | Autentikasi pengguna & pembuatan token JWT |
| `GET` | `/api/auth/me` | Terautentikasi | Mengambil profil pengguna aktif |
| `GET` | `/api/products` | Publik | Daftar seluruh komoditas terverifikasi |
| `GET` | `/api/products/:id` | Publik | Detail komoditas berdasarkan ID |
| `POST` | `/api/products` | `FARMER` | Menambahkan komoditas panen baru |
| `PATCH` | `/api/farmer/products/:id/stock` | `FARMER` | Memperbarui stok komoditas petani |
| `POST` | `/api/orders` | `CUSTOMER` | Membuat pesanan baru |
| `GET` | `/api/orders/my-orders` | `CUSTOMER` | Riwayat pesanan & status progres customer |
| `PATCH` | `/api/orders/:id/farmer-update` | `FARMER` | Memperbarui status pengantaran, jadwal ambil, & progres |
| `POST` | `/api/orders/:orderId/payment` | `CUSTOMER` | Mengunggah bukti transfer pembayaran |
| `GET` | `/api/admin/farmers/pending` | `ADMIN` | Daftar pengajuan mitra petani menunggu verifikasi |
| `PATCH` | `/api/admin/farmers/:id/status` | `ADMIN` | Menyetujui atau menolak akun petani |
| `GET` | `/api/admin/products/pending` | `ADMIN` | Daftar komoditas menunggu verifikasi |
| `PATCH` | `/api/admin/products/:id/status` | `ADMIN` | Menyetujui atau menolak komoditas |
| `GET` | `/api/admin/products/stock` | `ADMIN` | Monitoring stok seluruh komoditas |
| `GET` | `/api/admin/payments/pending` | `ADMIN` | Daftar pembayaran menunggu verifikasi |
| `GET` | `/api/admin/payments/:id/proof` | `ADMIN` | Melihat bukti pembayaran pesanan |
| `PATCH` | `/api/admin/payments/:id/status` | `ADMIN` | Memverifikasi atau menolak pembayaran |

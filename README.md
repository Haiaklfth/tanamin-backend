# TANAMIN

Aplikasi marketplace pertanian B2C dan *contract farming* (Titip Tanam) dengan arsitektur REST API (Express.js, PostgreSQL, Prisma ORM) dan antarmuka web (React, Vite, Tailwind CSS).

## Prasyarat

- Node.js 18+
- PostgreSQL
- npm

## Struktur Proyek

```text
tanamin-backend/
├── prisma/
│   ├── migrations/
│   ├── create-admin.js
│   └── schema.prisma
├── src/
│   ├── middleware/
│   │   └── auth.js
│   ├── app.js
│   ├── auth.js
│   ├── prisma.js
│   └── server.js
├── frontend/
│   ├── public/
│   ├── src/
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── uploads/
├── prisma.config.ts
└── package.json
```

## 1. Instalasi Dependensi

Instal dependensi backend dan frontend:

```bash
npm install
npm --prefix frontend install
```

## 2. Konfigurasi Environment

### Backend (`.env`)

Buat file `.env` di root repositori:

```env
PORT=3000
DATABASE_URL="postgresql://USERNAME:PASSWORD@localhost:5432/tanamin_db?schema=public"
JWT_SECRET="YOUR_SECRET_KEY"
ADMIN_NAME="Administrator"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="YOUR_STRONG_PASSWORD"
```

### Frontend (`frontend/.env`)

Salin `frontend/.env.example` menjadi `frontend/.env`:

```env
VITE_API_URL=http://localhost:3000/api
```

## 3. Migrasi Database & Akun Admin

Terapkan migrasi Prisma dan hasilkan Prisma Client:

```bash
npx prisma migrate deploy
npx prisma generate
```

Buat akun administrator awal (memerlukan `ADMIN_NAME`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD` minimal 12 karakter di `.env`):

```bash
node prisma/create-admin.js
```

## 4. Menjalankan Aplikasi

### Server Backend

```bash
npm run dev
```

Backend berjalan di `http://localhost:3000`.

### Server Frontend

```bash
npm --prefix frontend run dev
```

Frontend berjalan di `http://localhost:5173`.

### Build Produksi Frontend

```bash
npm --prefix frontend run build
```

## Endpoint API Utama

| Method | Endpoint | Akses |
|---|---|---|
| GET | `/api/health` | Publik |
| GET | `/api/db-check` | Publik |
| POST | `/api/auth/register` | Publik |
| POST | `/api/auth/login` | Publik |
| GET | `/api/auth/me` | Terautentikasi |
| GET | `/api/products` | Publik |
| GET | `/api/products/:id` | Publik |
| POST | `/api/products` | `FARMER` |
| PATCH | `/api/farmer/products/:id/stock` | `FARMER` |
| POST | `/api/orders` | `CUSTOMER` |
| GET | `/api/orders/my-orders` | `CUSTOMER` |
| POST | `/api/orders/:orderId/payment` | `CUSTOMER` |
| GET | `/api/admin/farmers/pending` | `ADMIN` |
| PATCH | `/api/admin/farmers/:id/status` | `ADMIN` |
| GET | `/api/admin/products/pending` | `ADMIN` |
| PATCH | `/api/admin/products/:id/status` | `ADMIN` |
| GET | `/api/admin/products/stock` | `ADMIN` |
| GET | `/api/admin/payments/pending` | `ADMIN` |
| GET | `/api/admin/payments/:id/proof` | `ADMIN` |
| PATCH | `/api/admin/payments/:id/status` | `ADMIN` |

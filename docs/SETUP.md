# RentIQ — Installation, Setup & Testing Guide

## 1. Prerequisites

- **Node.js:** v18.0.0 or higher (includes `npm`)
- **MySQL Server:** 8.0+ (with `InnoDB` storage engine enabled)
- **MySQL Workbench** or `mysql` CLI client

---

## 2. Environment Variables

Create `backend/.env` by copying `backend/.env.example` (never commit `.env` to version control):

```env
# MySQL Database Configuration
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=<your_mysql_password>
DB_NAME=rentiq

# Backend Server
PORT=5000

# Authentication (minimum 32 random characters recommended)
JWT_SECRET=<your_jwt_secret_key>

# Email Service (Optional - for password reset emails)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=<your_smtp_username>
SMTP_PASS=<your_smtp_password>
SMTP_FROM="RentIQ Support" <no-reply@rentiq.com>

# Frontend URL (used in email links)
FRONTEND_URL=http://localhost:5173

# AI Chat Assistant (Optional - falls back to local rule engine if unset)
OPENAI_API_KEY=<your_openai_api_key>
```

---

## 3. Database Setup

### Step 1: Create Schema & Seed Data
Execute [database/schema.sql](file:///c:/Projects/RentIQ/database/schema.sql) followed by [database/seed.sql](file:///c:/Projects/RentIQ/database/seed.sql) using either MySQL CLI or MySQL Workbench:

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

*(Note: `seed.sql` is idempotent and safe to run multiple times. It seeds vehicle categories including `Sports` and sample fleet vehicles without creating fake customer accounts or fake verification documents.)*

### Step 2: Provision an Administrator Account
From the `backend/` directory, run the interactive admin provisioning script:
```bash
cd backend
node scripts/createAdmin.js
```
Or promote an existing registered user:
```bash
node scripts/promoteAdmin.js --email user@example.com
```

See [docs/DATABASE.md](file:///c:/Projects/RentIQ/docs/DATABASE.md) for table details, relationships, and MySQL Workbench instructions.

---

## 4. Backend Installation & Running

```bash
cd backend
npm install
npm start
```

The backend API server runs at `http://localhost:5000`. Verify database connectivity via:
```bash
curl http://localhost:5000/api/health
```

Expected response:
```json
{
  "status": "ok",
  "message": "RentIQ backend is running",
  "database": "connected"
}
```

---

## 5. Frontend Installation & Running

In a separate terminal:
```bash
cd frontend
npm install
npm run dev
```

The frontend runs at `http://localhost:5173`.

To create a production build:
```bash
cd frontend
npm run build
```

---

## 6. Testing Instructions

Ensure the backend server and MySQL database are running before executing integration test suites:

```bash
# Core datetime booking, concurrency locking & hourly/daily pricing tests
node backend/scripts/runTests.js

# Authentication & password reset suite
node backend/scripts/testAuthSuite.js

# Vehicle specs & driving licence verification suite
node backend/scripts/testEnhancementsSuite.js

# Digital rental agreements & vehicle inspections suite
node backend/scripts/testPhase2Suite.js

# Wishlist API tests
node backend/scripts/testWishlistApi.js
```

# RentIQ — Smart Self-Drive Vehicle Rental Platform

RentIQ is a full-stack vehicle rental management platform built with **React**, **Node.js (Express)**, and **MySQL 8.0+**. It provides end-to-end fleet management, real-time hourly and daily reservations, regulatory compliance & driving licence verification, digital pickup/return inspections with photographic evidence, signed PDF rental agreements, and an AI-powered conversational assistant with smart vehicle recommendations.

---

## Technology Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 19, Vite 8, Redux Toolkit, React Router 7, Axios, Lucide Icons |
| **Backend** | Node.js, Express 5, `mysql2/promise`, JWT (`jsonwebtoken`), `bcryptjs`, Multer, PDFKit, Nodemailer |
| **Database** | MySQL 8.0+ (`InnoDB` engine, `utf8mb4_unicode_ci`) |
| **AI Integration** | OpenAI SDK with function calling + resilient local rule-based fallback engine |

---

## Main Features

- **Customer Booking Portal:** Search, filter (including **Sports**, SUV, Sedan, Hatchback, MUV, Luxury, Bike, Scooter, EV), compare vehicles, manage wishlist, select pickup/return schedules, and complete reservations with transparent hourly/daily pricing (`price_per_day / 24 * durationHours`).
- **Unified Availability & Booking Engine:** Real-time validation across operational status (`is_available`), verified customer driving licences, and overlapping reservations using MySQL transactional row locking (`SELECT ... FOR UPDATE`).
- **Driving Licence Governance:** Dual-sided driving licence submission, redesigned Admin Driving Licences console with live KPI stats, class/status filters, inline previews, version archival, and tamper-proof verification audit logs.
- **Digital Inspections & Rental Agreements:** Pickup and return condition checklists with evidence photos, toast notifications for inspection and booking status actions, automatic mileage/fuel delta tracking, customer inspection sign-off, and digitally accepted PDF rental agreements.
- **AI Chat Assistant & Smart Recommendations:** Floating AI chat widget supporting English and Hinglish queries, conversation memory, transparent pricing estimates, and ranked fleet recommendations.

---

## Project Structure

```
RentIQ/
├── backend/
│   ├── config/             # MySQL connection pool (db.js)
│   ├── controllers/        # Express route handlers (auth, bookings, vehicles, licences, inspections, agreements, admin, AI)
│   ├── middleware/         # JWT auth, admin role guard, rate limiting
│   ├── routes/             # Modular REST API route definitions
│   ├── scripts/            # Admin provisioning, migration helpers & automated test suites
│   ├── services/           # AI chat service & smart vehicle recommender
│   ├── uploads/            # Non-public file storage (customer licences, inspection photos, agreements)
│   ├── utils/              # Booking utilities, availability helper, PDF generator, email & file upload
│   ├── .env.example        # Environment variable template
│   └── server.js           # Express application entry point
├── database/
│   ├── schema.sql                                   # Consolidated MySQL 8.0 schema (15 tables)
│   ├── seed.sql                                     # Idempotent development seed data (categories & vehicles)
│   ├── migration_remove_deprecated_features.sql     # Drops removed location/maintenance/pricing objects
│   ├── migration_remove_vehicle_document_management.sql # Drops vehicle_documents & vehicle_document_versions
│   ├── migration_remove_reviews.sql                 # Drops unused reviews table
│   └── migration_*.sql                              # Historical incremental upgrade scripts
├── docs/
│   ├── DATABASE.md         # Database schema, ER diagram, relationships & MySQL setup
│   ├── FEATURES.md         # Complete customer, admin, AI & workflow feature guide
│   └── SETUP.md            # Installation, configuration, running & testing guide
└── frontend/
    ├── src/
    │   ├── components/     # Reusable UI, modals, AI widget
    │   ├── pages/          # Customer pages & Admin management dashboards
    │   ├── store/          # Redux store configuration
    │   └── api/            # Axios API client
    └── package.json
```

---

## Quick Start

1. **Create & Seed Database:**
   Run [database/schema.sql](file:///c:/Projects/RentIQ/database/schema.sql) and [database/seed.sql](file:///c:/Projects/RentIQ/database/seed.sql) in MySQL 8.0+ (see [docs/DATABASE.md](file:///c:/Projects/RentIQ/docs/DATABASE.md)).
2. **Configure Backend Environment:**
   Copy `backend/.env.example` to `backend/.env` and set your MySQL, JWT, SMTP, and optional OpenAI credentials.
3. **Install Dependencies & Provision Admin:**
   ```bash
   cd backend && npm install
   node scripts/createAdmin.js
   npm start
   ```
4. **Start Frontend:**
   ```bash
   cd frontend && npm install
   npm run dev
   ```

For detailed configuration, MySQL Workbench instructions, and test commands, see [docs/SETUP.md](file:///c:/Projects/RentIQ/docs/SETUP.md) and [docs/FEATURES.md](file:///c:/Projects/RentIQ/docs/FEATURES.md).

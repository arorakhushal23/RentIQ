# RentIQ — Database Architecture & Setup Guide

## 1. Overview & MySQL Configuration

RentIQ uses **MySQL 8.0+** as its relational database management system.

| Configuration Parameter | Value |
|-------------------------|-------|
| **Database Name** | `rentiq` |
| **Storage Engine** | `InnoDB` (ACID transactions, row-level locking, foreign key enforcement) |
| **Character Set** | `utf8mb4` |
| **Collation** | `utf8mb4_unicode_ci` |
| **Backend Driver** | `mysql2/promise` (configured in `backend/config/db.js`, pool limit: `10`, `dateStrings: true`) |
| **Total Tables** | **16** |
| **Total Foreign Keys** | **21** |

---

## 2. Complete Table List (16 Tables)

### A. Users & Authentication (2 Tables)
1. **`users`**: Stores customer and administrator accounts (`user_id`, `name`, `email` [UNIQUE], `password_hash`, `role` [`customer` | `admin`], `created_at`).
2. **`password_reset_tokens`**: Stores SHA-256 hashed password reset tokens (`id`, `user_id`, `token_hash`, `expires_at`, `used_at`, `created_at`).

### B. Fleet & Categories (2 Tables)
3. **`categories`**: Vehicle classification lookup (`category_id`, `name` [UNIQUE] — includes `Hatchback`, `Sedan`, `SUV`, `Bike`, `Scooter`, `EV`, `MUV`, `Luxury`, `Sports`, `Other`).
4. **`vehicles`**: Complete fleet catalog and specifications (`vehicle_id`, `category_id`, `name`, `brand`, `model`, `manufacturing_year`, `vehicle_color`, `registration_number` [UNIQUE], `registration_state`, `registration_date`, `registration_validity`, `fuel_type`, `mileage`, `engine_capacity`, `description`, `engine_number`, `chassis_number`, `vehicle_identification_number`, `doors`, `boot_space`, `max_passengers`, `seating_capacity`, `transmission`, `price_per_day`, `is_available`, `image_url`, `created_at`).

### C. Bookings & Payments (2 Tables)
5. **`bookings`**: Hourly and multi-day vehicle reservations (`booking_id`, `user_id`, `vehicle_id`, `pickup_datetime`, `return_datetime`, `start_date`, `end_date`, `total_price`, `status` [`pending` | `confirmed` | `active` | `cancelled` | `completed`], `created_at`). Enforces `CHECK (return_datetime > pickup_datetime)`.
6. **`payments`**: Payment ledger per booking (`payment_id`, `booking_id` [UNIQUE], `amount`, `payment_method` [`card` | `upi` | `cash`], `payment_status` [`pending` | `success` | `failed` | `refunded`], `paid_at`).

### D. Customer Engagement & Notifications (4 Tables)
7. **`wishlist`**: Saved customer vehicle bookmarks (composite PK `user_id`, `vehicle_id`, `added_at`).
8. **`reviews`**: Vehicle ratings and feedback (`review_id`, `user_id`, `vehicle_id`, `rating` [1–5 CHECK], `comment`, `created_at`, UNIQUE `(user_id, vehicle_id)`). *(Schema-ready for ratings module.)*
9. **`contact_messages`**: Customer support contact inquiries (`message_id`, `name`, `email`, `subject`, `message`, `created_at`).
10. **`notifications`**: In-app alerts for customers and admins (`notification_id`, `user_id`, `type`, `title`, `message`, `related_record_id`, `is_read`, `created_at`).

### E. Customer Driving Licences & Audit Trail (3 Tables)
11. **`customer_licenses`**: Active customer driving licence dossier (`id`, `user_id` [UNIQUE], `license_number`, `holder_name`, `date_of_birth`, `issue_date`, `expiry_date`, `vehicle_class`, `front_document_path`, `back_document_path`, `verification_status` [`not_submitted` | `pending` | `verified` | `rejected` | `expired`], `version`, `rejection_reason`, `verified_by`, `verified_at`, `created_at`, `updated_at`).
12. **`customer_license_history`**: Historical archive of previous customer driving licence submissions (`id`, `license_id`, `user_id`, `version_number`, `license_number`, `holder_name`, `date_of_birth`, `issue_date`, `expiry_date`, `vehicle_class`, `front_document_path`, `back_document_path`, `verification_status`, `rejection_reason`, `verified_by`, `verified_at`, `archived_at`).
13. **`document_verification_logs`**: Immutable audit trail for admin driving licence verification decisions (`id`, `document_type`, `document_id`, `reference_id`, `previous_status`, `new_status`, `admin_id`, `remarks`, `created_at`).

### F. Inspections & Digital Agreements (3 Tables)
14. **`vehicle_inspections`**: Pickup and return condition checklists (`id`, `booking_id`, `vehicle_id`, `inspection_type` [`pickup` | `return`], `odometer_reading`, `fuel_level`, `battery_percentage`, `exterior_condition`, `interior_condition`, `tyre_condition`, `headlights_condition`, `taillights_condition`, `mirrors_condition`, `windows_condition`, `brakes_condition`, `existing_scratches`, `existing_dents`, `damage_description`, `inspection_notes`, `customer_accepted`, `customer_accepted_at`, `inspected_by`, `created_at`, `updated_at`). Unique `(booking_id, inspection_type)`.
15. **`inspection_photos`**: Evidence images linked to an inspection (`id`, `inspection_id`, `photo_category`, `file_path`, `description`, `uploaded_at`).
16. **`rental_agreements`**: Digital rental contracts (`id`, `booking_id`, `user_id`, `agreement_number` [UNIQUE], `agreement_version`, `agreement_data` [JSON], `pdf_file_path`, `agreement_status`, `terms_accepted`, `accepted_at`, `created_at`, `updated_at`). Unique `(booking_id, agreement_version)`.

---

## 3. Foreign Key Relationships (21 Constraints)

| Child Table | Column | Parent Table | Referenced Column | On Delete |
|-------------|--------|--------------|-------------------|-----------|
| `password_reset_tokens` | `user_id` | `users` | `user_id` | `CASCADE` |
| `vehicles` | `category_id` | `categories` | `category_id` | `RESTRICT` |
| `bookings` | `user_id` | `users` | `user_id` | `CASCADE` |
| `bookings` | `vehicle_id` | `vehicles` | `vehicle_id` | `RESTRICT` |
| `payments` | `booking_id` | `bookings` | `booking_id` | `CASCADE` |
| `wishlist` | `user_id` | `users` | `user_id` | `CASCADE` |
| `wishlist` | `vehicle_id` | `vehicles` | `vehicle_id` | `CASCADE` |
| `reviews` | `user_id` | `users` | `user_id` | `CASCADE` |
| `reviews` | `vehicle_id` | `vehicles` | `vehicle_id` | `CASCADE` |
| `notifications` | `user_id` | `users` | `user_id` | `CASCADE` |
| `customer_licenses` | `user_id` | `users` | `user_id` | `CASCADE` |
| `customer_licenses` | `verified_by` | `users` | `user_id` | `SET NULL` |
| `customer_license_history` | `user_id` | `users` | `user_id` | `CASCADE` |
| `customer_license_history` | `verified_by` | `users` | `user_id` | `SET NULL` |
| `document_verification_logs` | `admin_id` | `users` | `user_id` | `CASCADE` |
| `vehicle_inspections` | `booking_id` | `bookings` | `booking_id` | `CASCADE` |
| `vehicle_inspections` | `vehicle_id` | `vehicles` | `vehicle_id` | `CASCADE` |
| `vehicle_inspections` | `inspected_by` | `users` | `user_id` | `RESTRICT` |
| `inspection_photos` | `inspection_id` | `vehicle_inspections` | `id` | `CASCADE` |
| `rental_agreements` | `booking_id` | `bookings` | `booking_id` | `CASCADE` |
| `rental_agreements` | `user_id` | `users` | `user_id` | `CASCADE` |

### Key Design Choices
- **`ON DELETE RESTRICT`** on `bookings.vehicle_id`, `vehicles.category_id`, and `vehicle_inspections.inspected_by` protects historical bookings, vehicle categories, and signed inspections from accidental deletion.
- **`ON DELETE SET NULL`** on admin reference columns (`verified_by`) preserves driving licence verification records even if a staff user is removed.
- **Row-Level Locking:** Booking creation runs inside a transaction using `SELECT ... FROM vehicles WHERE vehicle_id = ? FOR UPDATE` to prevent double-booking race conditions.

---

## 4. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ bookings : "places"
    users ||--o| customer_licenses : "submits"
    users ||--o{ customer_license_history : "archives"
    users ||--o{ document_verification_logs : "audits"
    users ||--o{ notifications : "receives"
    users ||--o{ password_reset_tokens : "requests"
    users ||--o{ reviews : "writes"
    users ||--o{ wishlist : "bookmarks"
    users ||--o{ rental_agreements : "signs"
    users ||--o{ vehicle_inspections : "inspects"

    categories ||--o{ vehicles : "classifies"

    vehicles ||--o{ bookings : "reserved_in"
    vehicles ||--o{ vehicle_inspections : "inspected_in"
    vehicles ||--o{ reviews : "receives"
    vehicles ||--o{ wishlist : "saved_in"

    bookings ||--o| payments : "paid_via"
    bookings ||--o| rental_agreements : "contract"
    bookings ||--o{ vehicle_inspections : "pickup_return"

    vehicle_inspections ||--o{ inspection_photos : "contains"
```

Standalone inquiry table: `contact_messages`.

---

## 5. Database Setup Instructions

### Option A: Fresh Installation (Recommended)

#### Using MySQL CLI
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

#### Using MySQL Workbench
1. Open **MySQL Workbench** and connect to your local MySQL 8.0+ server.
2. Go to **File → Open SQL Script...** and select `database/schema.sql`.
3. Click the **Execute** (lightning bolt) icon to create the `rentiq` database and all 16 tables.
4. Go to **File → Open SQL Script...**, select `database/seed.sql`, and click **Execute** to insert categories (including `Sports`) and sample fleet vehicles.
5. Refresh the **Schemas** sidebar and confirm `rentiq` displays 16 tables.

### Verify Setup
```sql
USE rentiq;

SELECT COUNT(*) AS total_tables
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'rentiq'; -- Expected: 16

SELECT COUNT(*) AS total_foreign_keys
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = 'rentiq' AND REFERENCED_TABLE_NAME IS NOT NULL; -- Expected: 21

SELECT category_id, name FROM categories ORDER BY category_id;
```

### Option B: Cleaning Up an Existing Legacy Database
If upgrading from an older schema that contains removed feature tables or booking columns, review and run the migration scripts after taking a database backup:
```bash
mysql -u root -p rentiq < database/migration_remove_deprecated_features.sql
mysql -u root -p rentiq < database/migration_remove_vehicle_document_management.sql
```
Both scripts preserve all vehicles, customer accounts, customer driving licences, bookings (including `total_price`), inspections, and rental agreements.

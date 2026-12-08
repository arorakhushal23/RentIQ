# RentIQ — System Features & Functional Workflows

## 1. Customer Features

- **Account & Security:**
  - Customer registration and JWT-authenticated login (`bcryptjs` password hashing).
  - Self-service profile management, password updates, and email-based forgot/reset password flow using hashed expiration tokens.
- **Fleet Discovery & Comparison:**
  - Browse vehicles by category (`Hatchback`, `Sedan`, `SUV`, `MUV`, `Luxury`, `Sports`, `Bike`, `Scooter`, `EV`, `Other`), transmission (`automatic` / `manual`), fuel type, seating capacity, and daily price range.
  - Side-by-side vehicle comparison tool and persistent **Wishlist** management.
  - Public vehicle detail pages automatically redact sensitive internal numbers (`engine_number`, `chassis_number`, `VIN`).
- **4-Step Booking Flow:**
  - Confirm vehicle availability, choose pickup/return dates & times, review transparent pricing (`price_per_day / 24 * durationHours`), and submit reservations.
- **Driving Licence Profile & Renewals:**
  - Upload front and back driving licence images (`PDF`, `JPG`, `PNG`, `WebP` up to 5MB), DL number, holder name, DOB, issue/expiry dates, and vehicle class (`LMV`, `MCWG`, etc.).
  - Track verification status (`not_submitted`, `pending`, `verified`, `rejected`, `expired`), resubmit updated licences, and view/download archived previous submissions.
- **In-App Notifications & Contact:**
  - Real-time notifications for licence decisions, rental agreements, inspections, and trip completion.
  - Contact form storing customer inquiries in `contact_messages`.

---

## 2. Admin Features

- **Operational Analytics Dashboard (`/admin`):**
  - Real-time fleet counters, booking state distribution, booking value totals, customer driving licence verification KPIs, pending inspections, and digital agreement metrics.
  - Full Dark Mode and Light Mode contrast support.
- **Fleet Management (`/admin/vehicles`):**
  - Create, edit, search, filter, and activate/deactivate vehicles across all categories (including **Sports**), with unified real-time availability badges.
- **Booking & Agreement Administration (`/admin/bookings`, `/admin/agreements`):**
  - Search and filter bookings by status, update booking lifecycle state through an interactive confirmation modal with toast notifications, launch pickup/return inspections, and download generated rental agreement PDFs.
- **Customer Driving Licences (`/admin/licenses`):**
  - Dedicated administrative KYC console featuring header submission summaries, five live clickable KPI statistic cards (`Total`, `Pending`, `Verified`, `Rejected`, `Expired`), keyword search, status & licence class filters (`LMV`, `MCWG`, etc.), paginated tabular view, and a tabbed Review Modal with inline front/back document previews, downloads, approval/rejection remarks, version history, and immutable verification audit trail.

---

## 3. AI Chat Assistant & Smart Vehicle Recommendations

- **Floating AI Assistant:** Accessible across customer pages with light/dark mode support, typing indicators, quick-action suggestion chips, and multi-turn conversation memory (supporting both English and Hinglish, typo tolerance, and follow-up references like *"Which one is cheaper?"* or *"I want the same car for 5 days"*).
- **Authoritative Tool & Fallback Architecture:**
  - Integrates OpenAI function calling (`search_and_recommend_vehicles`, `calculate_rental_pricing_estimate`) with a deterministic local rule-based fallback engine when offline or unconfigured.
  - Queries live MySQL inventory, filters by unified availability (`evaluateVehicleAvailability`), and computes hourly/daily quotes via `bookingUtils.js`.
- **Smart Vehicle Recommendation Service:**
  - Scores and ranks fleet vehicles against budget, passenger count, category, fuel type, transmission, trip type (`family`, `weekend`, `sports`, `economical`, `long_trip`), and booking eligibility, surfacing closest alternatives when exact matches are unavailable.

---

## 4. Booking & Availability Workflow

1. **Unified Availability Gatekeeper (`evaluateVehicleAvailability`):**
   - Evaluates operational status (`is_available`) and overlapping reservations (`pending`, `confirmed`, `active`).
2. **Customer Licence Gate:**
   - Verifies the customer has a `verified`, non-expired driving licence matching the vehicle category (`MCWG` for bikes/scooters, `LMV`/4-wheeler class for cars) before permitting booking creation.
3. **Concurrency-Safe Reservation & Transparent Pricing:**
   - Wraps booking creation in a MySQL transaction with `SELECT ... FOR UPDATE` on the target vehicle row to serialize concurrent bookings and prevent double-booking conflicts.
   - Calculates `total_price = calculateRentalPrice(price_per_day, durationHours)` and automatically generates a versioned contract in `rental_agreements`.

---

## 5. Vehicle Inspection Workflow

1. **Pickup Inspection:** Admin records starting `odometer_reading`, `fuel_level`, optional `battery_percentage`, multi-point condition checklist (exterior, interior, tyres, lights, mirrors, windows, brakes), existing scratches/dents, and categorized photos (`inspection_photos`), receiving instant top-right toast feedback.
2. **Customer Acceptance & Handover:** Handover is strictly blocked until the customer reviews and accepts the pickup inspection (`customer_accepted = TRUE`), after which admin transitions the booking to `active`.
3. **Return Inspection & Condition Delta:** Upon vehicle return, admin records final odometer (validated >= pickup odometer), return fuel level, and any new damage, computing distance travelled and fuel deficit before marking the booking `completed`.

---

## 6. Driving Licence Security & Verification Governance

- **Verification Audit Trail:** Every approval, rejection, submission, and resubmission records previous/new status, acting user/admin ID, and remarks in `document_verification_logs` (`document_type = 'customer_license'`), while archiving previous submissions in `customer_license_history`.
- **Upload Security:** Caps driving licence uploads at 5MB, enforces allowed extensions/MIMEs (`PDF`, `JPG`, `JPEG`, `PNG`, `WebP`), stores files outside the public static web root under `backend/uploads/customer_licenses/`, and sanitizes paths with `path.basename()`.

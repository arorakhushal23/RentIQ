-- ============================================================================
-- RentIQ Migration: Remove Vehicle Document Management Tables
-- Target RDBMS : MySQL 8.0+
-- IMPORTANT    : Review carefully and back up your database before executing on
--                a live `rentiq` database. Do NOT run destructively without review.
--                Preserves all vehicles, customers, bookings, inspections,
--                rental agreements, `customer_licenses`, `customer_license_history`,
--                and `document_verification_logs` (used by driving licence audits).
-- ============================================================================

USE rentiq;

-- 1. Drop version history table for vehicle documents first (depends on vehicles & users)
DROP TABLE IF EXISTS vehicle_document_versions;

-- 2. Drop primary vehicle documents table (depends on vehicles)
DROP TABLE IF EXISTS vehicle_documents;

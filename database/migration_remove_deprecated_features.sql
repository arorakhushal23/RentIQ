-- ============================================================================
-- RentIQ Migration: Remove Location/Delivery Pricing, Maintenance, and Smart Pricing
-- Target RDBMS : MySQL 8.0+
-- IMPORTANT    : Review carefully and back up your database before running on
--                an existing production/live `rentiq` database.
--                Preserves all existing booking records and `total_price` values.
-- ============================================================================

USE rentiq;

-- 1. Drop dependent pricing breakdown and post-rental charge tables
DROP TABLE IF EXISTS booking_additional_charges;
DROP TABLE IF EXISTS booking_price_breakdown;

-- 2. Drop Dynamic Pricing configuration tables
DROP TABLE IF EXISTS additional_charge_rules;
DROP TABLE IF EXISTS seasonal_pricing;
DROP TABLE IF EXISTS pricing_rules;

-- 3. Drop Vehicle Maintenance tables
DROP TABLE IF EXISTS maintenance_reminders;
DROP TABLE IF EXISTS vehicle_maintenance;

-- 4. Drop Location & Delivery Pricing tables
DROP TABLE IF EXISTS service_hubs;
DROP TABLE IF EXISTS delivery_pricing_rules;

-- 5. Remove deprecated location/delivery columns from `bookings` safely (idempotent)
DROP PROCEDURE IF EXISTS rentiq_drop_deprecated_booking_columns;
DELIMITER $$
CREATE PROCEDURE rentiq_drop_deprecated_booking_columns()
BEGIN
    DECLARE col_exists INT DEFAULT 0;

    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'pickup_address') THEN
        ALTER TABLE bookings DROP COLUMN pickup_address;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'pickup_latitude') THEN
        ALTER TABLE bookings DROP COLUMN pickup_latitude;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'pickup_longitude') THEN
        ALTER TABLE bookings DROP COLUMN pickup_longitude;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'drop_address') THEN
        ALTER TABLE bookings DROP COLUMN drop_address;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'drop_latitude') THEN
        ALTER TABLE bookings DROP COLUMN drop_latitude;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'drop_longitude') THEN
        ALTER TABLE bookings DROP COLUMN drop_longitude;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'route_distance_km') THEN
        ALTER TABLE bookings DROP COLUMN route_distance_km;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'estimated_travel_time') THEN
        ALTER TABLE bookings DROP COLUMN estimated_travel_time;
    END IF;
    IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'delivery_charge') THEN
        ALTER TABLE bookings DROP COLUMN delivery_charge;
    END IF;
END$$
DELIMITER ;

CALL rentiq_drop_deprecated_booking_columns();
DROP PROCEDURE IF EXISTS rentiq_drop_deprecated_booking_columns;

-- ============================================================================
-- RentIQ Vehicle Rental Platform — Complete Consolidated Database Schema
-- Target RDBMS : MySQL 8.0+
-- Engine       : InnoDB
-- Charset      : utf8mb4 (utf8mb4_unicode_ci)
-- Tables       : 16
-- Foreign Keys : 21
-- ============================================================================

CREATE DATABASE IF NOT EXISTS rentiq
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE rentiq;

-- ============================================================================
-- 1. USERS & AUTHENTICATION
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    user_id       INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100)                 NOT NULL,
    email         VARCHAR(150)                 NOT NULL,
    password_hash VARCHAR(255)                 NOT NULL,
    role          ENUM('customer', 'admin')    NOT NULL DEFAULT 'customer',
    created_at    TIMESTAMP                    NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id         INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT         NOT NULL,
    token_hash VARCHAR(64) NOT NULL,
    expires_at DATETIME    NOT NULL,
    used_at    DATETIME    NULL,
    created_at TIMESTAMP   NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_reset_token_hash (token_hash),
    INDEX idx_reset_user_expires (user_id, expires_at),
    CONSTRAINT fk_reset_tokens_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. VEHICLE CATEGORIES & FLEET MANAGEMENT
-- ============================================================================

CREATE TABLE IF NOT EXISTS categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(50) NOT NULL,

    UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vehicles (
    vehicle_id                    INT AUTO_INCREMENT PRIMARY KEY,
    category_id                   INT                                                 NOT NULL,
    name                          VARCHAR(100)                                        NOT NULL,
    brand                         VARCHAR(50)                                         NULL,
    model                         VARCHAR(100)                                        NULL,
    manufacturing_year            INT                                                 NULL,
    vehicle_color                 VARCHAR(50)                                         NULL,
    registration_number           VARCHAR(50)                                         NULL,
    registration_state            VARCHAR(100)                                        NULL,
    registration_date             DATE                                                NULL,
    registration_validity         DATE                                                NULL,
    fuel_type                     ENUM('petrol', 'diesel', 'electric', 'hybrid', 'cng') NULL DEFAULT 'petrol',
    mileage                       VARCHAR(50)                                         NULL,
    engine_capacity               VARCHAR(100)                                        NULL,
    description                   TEXT                                                NULL,
    engine_number                 VARCHAR(100)                                        NULL,
    chassis_number                VARCHAR(100)                                        NULL,
    vehicle_identification_number VARCHAR(100)                                        NULL,
    doors                         INT                                                 NULL DEFAULT 4,
    boot_space                    VARCHAR(50)                                         NULL,
    max_passengers                INT                                                 NULL,
    seating_capacity              INT                                                 NOT NULL,
    transmission                  ENUM('automatic', 'manual')                         NOT NULL,
    price_per_day                 DECIMAL(10, 2)                                      NOT NULL,
    is_available                  BOOLEAN                                             NULL DEFAULT TRUE,
    image_url                     VARCHAR(255)                                        NULL,
    created_at                    TIMESTAMP                                           NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY idx_vehicles_registration_number (registration_number),
    INDEX idx_vehicles_category (category_id),
    INDEX idx_vehicles_available (is_available),
    CONSTRAINT fk_vehicles_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. BOOKINGS & PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS bookings (
    booking_id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT                                                           NOT NULL,
    vehicle_id      INT                                                           NOT NULL,
    pickup_datetime DATETIME                                                      NOT NULL,
    return_datetime DATETIME                                                      NOT NULL,
    start_date      DATE                                                          NULL,
    end_date        DATE                                                          NULL,
    total_price     DECIMAL(10, 2)                                                NOT NULL,
    status          ENUM('pending', 'confirmed', 'active', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
    created_at      TIMESTAMP                                                     NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_bookings_user (user_id),
    INDEX idx_bookings_status (status),
    INDEX idx_bookings_vehicle_datetime (vehicle_id, pickup_datetime, return_datetime),
    CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_bookings_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
    CONSTRAINT bookings_chk_datetime CHECK (return_datetime > pickup_datetime)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
    payment_id     INT AUTO_INCREMENT PRIMARY KEY,
    booking_id     INT                                              NOT NULL,
    amount         DECIMAL(10, 2)                                   NOT NULL,
    payment_method ENUM('card', 'upi', 'cash')                      NOT NULL,
    payment_status ENUM('pending', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    paid_at        TIMESTAMP                                        NULL,

    UNIQUE KEY uq_payments_booking (booking_id),
    CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. CUSTOMER ENGAGEMENT, SUPPORT & NOTIFICATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS wishlist (
    user_id    INT       NOT NULL,
    vehicle_id INT       NOT NULL,
    added_at   TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, vehicle_id),
    INDEX idx_wishlist_vehicle (vehicle_id),
    CONSTRAINT fk_wishlist_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_wishlist_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    review_id  INT       AUTO_INCREMENT PRIMARY KEY,
    user_id    INT       NOT NULL,
    vehicle_id INT       NOT NULL,
    rating     TINYINT   NOT NULL,
    comment    TEXT      NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_reviews_user_vehicle (user_id, vehicle_id),
    INDEX idx_reviews_vehicle (vehicle_id),
    CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_reviews_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE CASCADE,
    CONSTRAINT reviews_chk_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
    message_id INT AUTO_INCREMENT PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    email      VARCHAR(150) NOT NULL,
    subject    VARCHAR(200) NOT NULL,
    message    TEXT         NOT NULL,
    created_at TIMESTAMP    NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
    notification_id   INT AUTO_INCREMENT PRIMARY KEY,
    user_id           INT          NOT NULL,
    type              VARCHAR(50)  NOT NULL,
    title             VARCHAR(150) NOT NULL,
    message           TEXT         NOT NULL,
    related_record_id INT          NULL,
    is_read           BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMP    NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_notif_user_read (user_id, is_read),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. DRIVING LICENCES & VERIFICATION HISTORY
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_licenses (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    user_id             INT                                                              NOT NULL,
    license_number      VARCHAR(100)                                                     NOT NULL,
    holder_name         VARCHAR(150)                                                     NOT NULL,
    date_of_birth       DATE                                                             NULL,
    issue_date          DATE                                                             NOT NULL,
    expiry_date         DATE                                                             NOT NULL,
    vehicle_class       VARCHAR(50)                                                      NOT NULL DEFAULT 'LMV',
    front_document_path VARCHAR(255)                                                     NOT NULL,
    back_document_path  VARCHAR(255)                                                     NULL,
    verification_status ENUM('not_submitted', 'pending', 'verified', 'rejected', 'expired') NOT NULL DEFAULT 'pending',
    version             INT                                                              NOT NULL DEFAULT 1,
    rejection_reason    TEXT                                                             NULL,
    verified_by         INT                                                              NULL,
    verified_at         DATETIME                                                         NULL,
    created_at          TIMESTAMP                                                        NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP                                                        NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_cust_lic_user (user_id),
    INDEX idx_cust_lic_status (verification_status),
    INDEX idx_cust_lic_verified_by (verified_by),
    CONSTRAINT fk_cust_lic_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_cust_lic_verified_by FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_license_history (
    id                  INT AUTO_INCREMENT PRIMARY KEY,
    license_id          INT          NOT NULL,
    user_id             INT          NOT NULL,
    version_number      INT          NOT NULL DEFAULT 1,
    license_number      VARCHAR(100) NOT NULL,
    holder_name         VARCHAR(150) NOT NULL,
    date_of_birth       DATE         NULL,
    issue_date          DATE         NOT NULL,
    expiry_date         DATE         NOT NULL,
    vehicle_class       VARCHAR(50)  NOT NULL DEFAULT 'LMV',
    front_document_path VARCHAR(255) NOT NULL,
    back_document_path  VARCHAR(255) NULL,
    verification_status VARCHAR(50)  NOT NULL,
    rejection_reason    TEXT         NULL,
    verified_by         INT          NULL,
    verified_at         DATETIME     NULL,
    archived_at         TIMESTAMP    NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_lic_hist_user (user_id),
    INDEX idx_lic_hist_lic (license_id),
    INDEX idx_lic_hist_verified_by (verified_by),
    CONSTRAINT fk_lic_hist_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_lic_hist_verified_by FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_verification_logs (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    document_type   ENUM('vehicle_document', 'customer_license') NOT NULL,
    document_id     INT                                          NOT NULL,
    reference_id    VARCHAR(100)                                 NULL,
    previous_status VARCHAR(50)                                  NOT NULL,
    new_status      VARCHAR(50)                                  NOT NULL,
    admin_id        INT                                          NOT NULL,
    remarks         TEXT                                         NULL,
    created_at      TIMESTAMP                                    NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_doc_verif_doc (document_type, document_id),
    INDEX idx_doc_verif_admin (admin_id),
    INDEX idx_doc_verif_created (created_at),
    CONSTRAINT fk_doc_verif_admin FOREIGN KEY (admin_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. VEHICLE INSPECTIONS, PHOTOS & RENTAL AGREEMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS vehicle_inspections (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    booking_id           INT                                                  NOT NULL,
    vehicle_id           INT                                                  NOT NULL,
    inspection_type      ENUM('pickup', 'return')                             NOT NULL,
    odometer_reading     INT                                                  NOT NULL,
    fuel_level           INT                                                  NOT NULL COMMENT 'Percentage 0-100',
    battery_percentage   INT                                                  NULL COMMENT 'Percentage 0-100 for EVs',
    exterior_condition   ENUM('excellent', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
    interior_condition   ENUM('excellent', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
    tyre_condition       ENUM('excellent', 'good', 'fair', 'poor', 'worn')    NOT NULL DEFAULT 'good',
    headlights_condition ENUM('working', 'damaged', 'not_working')            NOT NULL DEFAULT 'working',
    taillights_condition ENUM('working', 'damaged', 'not_working')            NOT NULL DEFAULT 'working',
    mirrors_condition    ENUM('intact', 'scratched', 'damaged')               NOT NULL DEFAULT 'intact',
    windows_condition    ENUM('intact', 'scratched', 'cracked')               NOT NULL DEFAULT 'intact',
    brakes_condition     ENUM('optimal', 'satisfactory', 'needs_attention')   NOT NULL DEFAULT 'optimal',
    existing_scratches   TEXT                                                 NULL,
    existing_dents       TEXT                                                 NULL,
    damage_description   TEXT                                                 NULL,
    inspection_notes     TEXT                                                 NULL,
    customer_accepted    BOOLEAN                                              NOT NULL DEFAULT FALSE,
    customer_accepted_at TIMESTAMP                                            NULL,
    inspected_by         INT                                                  NOT NULL,
    created_at           TIMESTAMP                                            NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP                                            NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_booking_inspection_type (booking_id, inspection_type),
    INDEX idx_vehicle_inspections_vehicle (vehicle_id),
    INDEX idx_vehicle_inspections_inspector (inspected_by),
    CONSTRAINT fk_inspections_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
    CONSTRAINT fk_inspections_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE CASCADE,
    CONSTRAINT fk_inspections_inspector FOREIGN KEY (inspected_by) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inspection_photos (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    inspection_id  INT                                                                                  NOT NULL,
    photo_category ENUM('front', 'rear', 'left', 'right', 'interior', 'dashboard', 'damage', 'tyres', 'other') NOT NULL,
    file_path      VARCHAR(500)                                                                         NOT NULL,
    description    VARCHAR(255)                                                                         NULL,
    uploaded_at    TIMESTAMP                                                                            NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_inspection_photos_insp (inspection_id),
    CONSTRAINT fk_inspection_photos_insp FOREIGN KEY (inspection_id) REFERENCES vehicle_inspections(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rental_agreements (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    booking_id        INT                                                                NOT NULL,
    user_id           INT                                                                NOT NULL,
    agreement_number  VARCHAR(100)                                                       NOT NULL,
    agreement_version INT                                                                NOT NULL DEFAULT 1,
    agreement_data    JSON                                                               NOT NULL,
    pdf_file_path     VARCHAR(500)                                                       NULL,
    agreement_status  ENUM('generated', 'awaiting_acceptance', 'accepted', 'cancelled')  NOT NULL DEFAULT 'awaiting_acceptance',
    terms_accepted    BOOLEAN                                                            NOT NULL DEFAULT FALSE,
    accepted_at       TIMESTAMP                                                          NULL,
    created_at        TIMESTAMP                                                          NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP                                                          NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_agreement_number (agreement_number),
    UNIQUE KEY unique_booking_agreement (booking_id, agreement_version),
    INDEX idx_rental_agreements_user (user_id),
    CONSTRAINT fk_agreements_booking FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
    CONSTRAINT fk_agreements_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

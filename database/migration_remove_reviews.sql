-- ============================================================================
-- RentIQ Migration: Safely Remove Unused `reviews` Table
-- Target RDBMS : MySQL 8.0+
-- IMPORTANT    : Review carefully and back up your database before running on
--                a live `rentiq` database. Do NOT drop unrelated tables.
--                Preserves `users`, `vehicles`, `bookings`, `payments`,
--                `customer_licenses`, `vehicle_inspections`, `rental_agreements`,
--                and all existing records.
-- ============================================================================

USE rentiq;

-- 1. Safely drop any foreign keys in other tables that might reference `reviews`
--    (Audit confirmed zero incoming FKs exist in the standard schema; this check
--     guarantees safe idempotent execution if custom constraints were added.)
DROP PROCEDURE IF EXISTS rentiq_drop_reviews_references;
DELIMITER $$
CREATE PROCEDURE rentiq_drop_reviews_references()
BEGIN
    DECLARE done INT DEFAULT FALSE;
    DECLARE v_table_name VARCHAR(128);
    DECLARE v_constraint_name VARCHAR(128);

    DECLARE fk_cursor CURSOR FOR
        SELECT TABLE_NAME, CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND REFERENCED_TABLE_NAME = 'reviews';

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;

    OPEN fk_cursor;
    read_loop: LOOP
        FETCH fk_cursor INTO v_table_name, v_constraint_name;
        IF done THEN
            LEAVE read_loop;
        END IF;

        SET @drop_fk_sql = CONCAT(
            'ALTER TABLE `', v_table_name, '` DROP FOREIGN KEY `', v_constraint_name, '`'
        );
        PREPARE stmt FROM @drop_fk_sql;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END LOOP;
    CLOSE fk_cursor;
END$$
DELIMITER ;

CALL rentiq_drop_reviews_references();
DROP PROCEDURE IF EXISTS rentiq_drop_reviews_references;

-- 2. Drop the unused `reviews` table (also removes its outgoing FKs to `users` and `vehicles`,
--    its unique index on (user_id, vehicle_id), vehicle index, and rating CHECK constraint)
DROP TABLE IF EXISTS reviews;

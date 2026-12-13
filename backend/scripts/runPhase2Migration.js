const db = require('../config/db');

async function runPhase2Migration() {
    let connection;
    try {
        console.log('--- Starting RentIQ Phase 2 Database Migration ---');
        connection = await db.getConnection();

        // 1. Update booking status enum to include 'active' (vehicle handover completed)
        console.log('1. Updating bookings.status enum...');
        await connection.query(`
            ALTER TABLE bookings 
            MODIFY COLUMN status ENUM('pending', 'confirmed', 'active', 'cancelled', 'completed') NOT NULL DEFAULT 'pending'
        `);
        console.log('   ✓ Updated bookings.status enum (added active status)');

        // 2. Create vehicle_inspections
        console.log('2. Creating vehicle_inspections table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS vehicle_inspections (
                id INT AUTO_INCREMENT PRIMARY KEY,
                booking_id INT NOT NULL,
                vehicle_id INT NOT NULL,
                inspection_type ENUM('pickup', 'return') NOT NULL,
                odometer_reading INT NOT NULL,
                fuel_level INT NOT NULL COMMENT 'Percentage 0-100',
                battery_percentage INT NULL COMMENT 'Percentage 0-100 for EVs',
                exterior_condition ENUM('excellent', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
                interior_condition ENUM('excellent', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
                tyre_condition ENUM('excellent', 'good', 'fair', 'poor', 'worn') NOT NULL DEFAULT 'good',
                headlights_condition ENUM('working', 'damaged', 'not_working') NOT NULL DEFAULT 'working',
                taillights_condition ENUM('working', 'damaged', 'not_working') NOT NULL DEFAULT 'working',
                mirrors_condition ENUM('intact', 'scratched', 'damaged') NOT NULL DEFAULT 'intact',
                windows_condition ENUM('intact', 'scratched', 'cracked') NOT NULL DEFAULT 'intact',
                brakes_condition ENUM('optimal', 'satisfactory', 'needs_attention') NOT NULL DEFAULT 'optimal',
                existing_scratches TEXT NULL,
                existing_dents TEXT NULL,
                damage_description TEXT NULL,
                inspection_notes TEXT NULL,
                customer_accepted BOOLEAN NOT NULL DEFAULT FALSE,
                customer_accepted_at TIMESTAMP NULL,
                inspected_by INT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                
                FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
                FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE CASCADE,
                FOREIGN KEY (inspected_by) REFERENCES users(user_id) ON DELETE RESTRICT,
                UNIQUE KEY unique_booking_inspection_type (booking_id, inspection_type)
            )
        `);
        console.log('   ✓ vehicle_inspections created');

        // 3. Create inspection_photos
        console.log('3. Creating inspection_photos table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS inspection_photos (
                id INT AUTO_INCREMENT PRIMARY KEY,
                inspection_id INT NOT NULL,
                photo_category ENUM('front', 'rear', 'left', 'right', 'interior', 'dashboard', 'damage', 'tyres', 'other') NOT NULL,
                file_path VARCHAR(500) NOT NULL,
                description VARCHAR(255) NULL,
                uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                
                FOREIGN KEY (inspection_id) REFERENCES vehicle_inspections(id) ON DELETE CASCADE
            )
        `);
        console.log('   ✓ inspection_photos created');

        // 4. Create rental_agreements
        console.log('4. Creating rental_agreements table...');
        await connection.query(`
            CREATE TABLE IF NOT EXISTS rental_agreements (
                id INT AUTO_INCREMENT PRIMARY KEY,
                booking_id INT NOT NULL,
                user_id INT NOT NULL,
                agreement_number VARCHAR(100) NOT NULL UNIQUE,
                agreement_version INT NOT NULL DEFAULT 1,
                agreement_data JSON NOT NULL,
                pdf_file_path VARCHAR(500) NULL,
                agreement_status ENUM('generated', 'awaiting_acceptance', 'accepted', 'cancelled') NOT NULL DEFAULT 'awaiting_acceptance',
                terms_accepted BOOLEAN NOT NULL DEFAULT FALSE,
                accepted_at TIMESTAMP NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                
                FOREIGN KEY (booking_id) REFERENCES bookings(booking_id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
                UNIQUE KEY unique_booking_agreement (booking_id, agreement_version)
            )
        `);
        console.log('   ✓ rental_agreements created');

        console.log('\n--- Phase 2 Database Migration Finished Successfully! ---');
        process.exit(0);
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    } finally {
        if (connection) connection.release();
    }
}

runPhase2Migration();


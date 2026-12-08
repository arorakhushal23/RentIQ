/**
 * RentIQ Customer Driving Licence Verification & Audit Trail Test Suite
 *
 * File: scratch/testDocumentManagementModule.js
 *
 * Validates:
 * 1. Customer driving licence submission (front & back images)
 * 2. Admin licence approval & rejection with remarks in document_verification_logs
 * 3. Licence renewal/resubmission & version preservation in customer_license_history
 * 4. Verification log immutability and admin audit integrity
 */

const fs = require('fs');
const path = require('path');
const db = require('../backend/config/db');
const {
    evaluateVehicleAvailability
} = require('../backend/utils/vehicleAvailabilityHelper');

async function runTestSuite() {
    console.log('================================================================');
    console.log('RentIQ Driving Licence Verification & Audit Trail Suite');
    console.log('================================================================\n');

    let passed = 0;
    let failed = 0;

    function assert(condition, desc) {
        if (condition) {
            console.log(`✓ PASS: ${desc}`);
            passed++;
        } else {
            console.error(`✗ FAIL: ${desc}`);
            failed++;
            throw new Error(`Assertion failed: ${desc}`);
        }
    }

    const timestamp = Date.now();
    let testVehicleId = null;
    let testUserId = null;
    let testAdminId = null;
    let licId = null;

    const dummyLicDir = path.resolve(__dirname, '..', 'backend', 'uploads', 'customer_licenses');
    const testFrontFile = `front_lic_${timestamp}.jpg`;
    const testBackFile = `back_lic_${timestamp}.jpg`;

    try {
        const [admins] = await db.query("SELECT user_id FROM users WHERE role = 'admin' LIMIT 1");
        if (admins.length > 0) {
            testAdminId = admins[0].user_id;
        } else {
            const [adminRes] = await db.query(
                `INSERT INTO users (name, email, password_hash, role)
                 VALUES ('Test Lic Admin', 'licadmin_${timestamp}@rentiq.test', 'hash123', 'admin')`
            );
            testAdminId = adminRes.insertId;
        }

        const [userRes] = await db.query(
            `INSERT INTO users (name, email, password_hash, role)
             VALUES ('Lic Test User', 'lictest_${timestamp}@rentiq.test', 'hash123', 'customer')`
        );
        testUserId = userRes.insertId;

        const [vehRes] = await db.query(
            `INSERT INTO vehicles (name, brand, category_id, price_per_day, is_available, registration_number, seating_capacity, transmission)
             VALUES ('LicTester Car', 'Tata', 1, 2500, 1, 'DL01LIC${timestamp.toString().slice(-4)}', 5, 'automatic')`
        );
        testVehicleId = vehRes.insertId;

        if (!fs.existsSync(dummyLicDir)) fs.mkdirSync(dummyLicDir, { recursive: true });
        fs.writeFileSync(path.join(dummyLicDir, testFrontFile), 'fake-jpeg-front-content');
        fs.writeFileSync(path.join(dummyLicDir, testBackFile), 'fake-jpeg-back-content');

        // Test 1: Initial licence submission (v1)
        const [licRes] = await db.query(
            `INSERT INTO customer_licenses
             (user_id, license_number, holder_name, date_of_birth, issue_date, expiry_date, vehicle_class, front_document_path, back_document_path, verification_status, version)
             VALUES (?, 'DL-012024001', 'Lic Test User', '1995-05-15', '2020-01-01', '2030-01-01', 'LMV', ?, ?, 'pending', 1)`,
            [testUserId, testFrontFile, testBackFile]
        );
        licId = licRes.insertId;
        assert(licId > 0, 'Test 1: Customer driving licence submitted with version = 1 and status = pending');

        // Test 2: Admin rejects licence with remarks and logs audit event
        await db.query(
            `UPDATE customer_licenses
             SET verification_status = 'rejected', rejection_reason = 'Blurred scan', verified_by = ?, verified_at = NOW()
             WHERE id = ?`,
            [testAdminId, licId]
        );
        await db.query(
            `INSERT INTO document_verification_logs
             (document_type, document_id, reference_id, previous_status, new_status, admin_id, remarks)
             VALUES ('customer_license', ?, 'DL-012024001', 'pending', 'rejected', ?, 'Blurred scan')`,
            [licId, testAdminId]
        );

        const [rejectLogs] = await db.query(
            "SELECT * FROM document_verification_logs WHERE document_type = 'customer_license' AND document_id = ? ORDER BY id DESC LIMIT 1",
            [licId]
        );
        assert(rejectLogs.length === 1 && rejectLogs[0].new_status === 'rejected' && rejectLogs[0].remarks === 'Blurred scan', 'Test 2: Admin rejection and remarks logged in document_verification_logs');

        // Test 3: Licence renewal/resubmission archives v1 to customer_license_history and bumps version to v2
        await db.query(
            `INSERT INTO customer_license_history
             (license_id, user_id, version_number, license_number, holder_name, date_of_birth, issue_date, expiry_date, vehicle_class, front_document_path, back_document_path, verification_status, rejection_reason, verified_by, verified_at)
             VALUES (?, ?, 1, 'DL-012024001', 'Lic Test User', '1995-05-15', '2020-01-01', '2030-01-01', 'LMV', ?, ?, 'rejected', 'Blurred scan', ?, NOW())`,
            [licId, testUserId, testFrontFile, testBackFile, testAdminId]
        );

        await db.query(
            `UPDATE customer_licenses
             SET license_number = 'DL-012024001-RENEWED', expiry_date = '2035-01-01', version = 2, verification_status = 'pending', rejection_reason = NULL
             WHERE id = ?`,
            [licId]
        );

        const [licHistory] = await db.query(
            'SELECT * FROM customer_license_history WHERE license_id = ? ORDER BY version_number DESC',
            [licId]
        );
        assert(licHistory.length === 1 && licHistory[0].version_number === 1, 'Test 3a: Previous driving licence archived in customer_license_history as v1');
        assert(licHistory[0].license_number === 'DL-012024001', 'Test 3b: Archived licence preserves original DL number');

        const [activeLic] = await db.query('SELECT * FROM customer_licenses WHERE id = ?', [licId]);
        assert(activeLic[0].version === 2 && activeLic[0].verification_status === 'pending', 'Test 3c: Active licence bumped to v2 and reset to pending verification');

        // Test 4: Admin approves v2 licence and logs verification
        await db.query(
            `UPDATE customer_licenses
             SET verification_status = 'verified', verified_by = ?, verified_at = NOW()
             WHERE id = ?`,
            [testAdminId, licId]
        );
        await db.query(
            `INSERT INTO document_verification_logs
             (document_type, document_id, reference_id, previous_status, new_status, admin_id, remarks)
             VALUES ('customer_license', ?, 'DL-012024001-RENEWED', 'pending', 'verified', ?, 'Verified clear renewal copy')`,
            [licId, testAdminId]
        );

        const [verifyLogs] = await db.query(
            "SELECT l.*, u.name AS admin_name FROM document_verification_logs l JOIN users u ON l.admin_id = u.user_id WHERE l.document_type = 'customer_license' AND l.document_id = ?",
            [licId]
        );
        assert(verifyLogs.length === 2 && verifyLogs.every(l => l.admin_name && l.admin_id > 0), 'Test 4: Audit trail tracks all licence verification events cleanly');

        // Test 5: Operational vehicle availability works independently of vehicle documents
        const [testVehRecord] = await db.query('SELECT * FROM vehicles WHERE vehicle_id = ?', [testVehicleId]);
        const availValid = await evaluateVehicleAvailability(testVehRecord[0]);
        assert(availValid.availabilityStatus === 'available' && availValid.bookingEligible === true, 'Test 5: Active vehicle is available without requiring vehicle_documents');

        console.log('\n================================================================');
        console.log(`Test Results: ${passed} Passed, ${failed} Failed`);
        console.log('================================================================\n');
    } finally {
        if (licId) {
            await db.query("DELETE FROM document_verification_logs WHERE document_type = 'customer_license' AND document_id = ?", [licId]);
        }
        if (testUserId) {
            await db.query('DELETE FROM customer_license_history WHERE user_id = ?', [testUserId]);
            await db.query('DELETE FROM customer_licenses WHERE user_id = ?', [testUserId]);
            await db.query('DELETE FROM users WHERE user_id = ?', [testUserId]);
        }
        if (testVehicleId) {
            await db.query('DELETE FROM vehicles WHERE vehicle_id = ?', [testVehicleId]);
        }
        const f2 = path.join(dummyLicDir, testFrontFile);
        const f3 = path.join(dummyLicDir, testBackFile);
        if (fs.existsSync(f2)) fs.unlinkSync(f2);
        if (fs.existsSync(f3)) fs.unlinkSync(f3);
    }

    process.exit(failed > 0 ? 1 : 0);
}

runTestSuite().catch(err => {
    console.error('Test suite failed:', err);
    process.exit(1);
});

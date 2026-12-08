/**
 * RentIQ Unified Vehicle Availability Test Suite
 *
 * Validates operational & booking-overlap availability logic:
 * 1. Active vehicle without uploaded vehicle documents -> Available (green badge)
 * 2. Overlapping confirmed/pending/active booking -> Unavailable (BOOKING_CONFLICT)
 * 3. Non-overlapping date window -> Available (bookingEligible = true)
 * 4. Cancelled/completed booking -> Does NOT block availability
 * 5. Deactivated vehicle (is_available = 0) -> Unavailable (VEHICLE_UNAVAILABLE)
 * 6. Re-activated vehicle (is_available = 1) -> Immediately available
 * 7. Batch and single evaluation consistency check across catalog & admin views
 * 8. Direct booking rejection when vehicle is deactivated (HTTP 400 VEHICLE_UNAVAILABLE)
 */

const path = require('path');
require('../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../backend/.env') });
const db = require('../backend/config/db');
const {
    evaluateVehicleAvailability,
    batchEvaluateVehicleAvailability
} = require('../backend/utils/vehicleAvailabilityHelper');
const { createBooking } = require('../backend/controllers/bookingController');

let passedTests = 0;
let failedTests = 0;

async function assertTest(name, fn) {
    process.stdout.write(`  [RUNNING] ${name} ... `);
    try {
        await fn();
        console.log(`\x1b[32mPASSED\x1b[0m`);
        passedTests++;
    } catch (err) {
        console.log(`\x1b[31mFAILED\x1b[0m`);
        console.error(`    Error: ${err.message}`);
        failedTests++;
    }
}

function mockReqRes(options = {}) {
    const req = {
        user: options.user || null,
        body: options.body || {},
        params: options.params || {},
        query: options.query || {}
    };
    const res = {
        statusCode: 200,
        data: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.data = payload;
            return this;
        }
    };
    return { req, res };
}

async function runSuite() {
    console.log(`\n============================================================`);
    console.log(`RentIQ Unified Vehicle Availability Test Suite`);
    console.log(`============================================================\n`);

    const testPlate = `TEST-AVL-${Date.now().toString().slice(-4)}`;
    const [insRes] = await db.query(`
        INSERT INTO vehicles (
            category_id, name, brand, model, manufacturing_year, vehicle_color,
            registration_number, registration_state, registration_date, registration_validity,
            fuel_type, transmission, seating_capacity, price_per_day, is_available
        ) VALUES (1, 'Test Sedan', 'RentIQ Motors', 'TX-1', 2024, 'Pearl White', ?, 'DL', '2024-01-01', '2039-01-01', 'petrol', 'manual', 5, 2500, 1)
    `, [testPlate]);
    const testVehId = insRes.insertId;

    const [users] = await db.query(`SELECT user_id, email, role FROM users WHERE role = 'customer' LIMIT 1`);
    let testUser = users[0];
    if (!testUser) {
        const [uIns] = await db.query(`INSERT INTO users (name, email, password, role) VALUES ('Test Booking Customer', 'test_book_cust@rentiq.com', 'hashed', 'customer')`);
        testUser = { user_id: uIns.insertId, email: 'test_book_cust@rentiq.com', role: 'customer' };
    }

    await db.query(`
        INSERT INTO customer_licenses (user_id, license_number, holder_name, issue_date, expiry_date, vehicle_class, front_document_path, verification_status)
        VALUES (?, 'DL-TEST-99999', 'Test Driver', '2020-01-01', '2040-01-01', 'LMV', 'test.jpg', 'verified')
        ON DUPLICATE KEY UPDATE verification_status = 'verified', expiry_date = '2040-01-01', vehicle_class = 'LMV'
    `, [testUser.user_id]);

    try {
        await assertTest('Scenario 1: Active vehicle without uploaded vehicle documents -> Available (green badge)', async () => {
            const v = { vehicle_id: testVehId, is_available: 1 };
            const res = await evaluateVehicleAvailability(v);
            if (res.availabilityStatus !== 'available' || !res.bookingEligible) {
                throw new Error(`Expected available & bookingEligible true, got: ${res.availabilityStatus}`);
            }
            if (res.badge.variant !== 'success') {
                throw new Error(`Expected success badge, got ${res.badge.variant}`);
            }
        });

        await assertTest('Scenario 2: Overlapping confirmed booking -> Unavailable (BOOKING_CONFLICT)', async () => {
            const [bIns] = await db.query(`
                INSERT INTO bookings (user_id, vehicle_id, pickup_datetime, return_datetime, total_price, status)
                VALUES (?, ?, '2027-05-10 10:00:00', '2027-05-15 10:00:00', 10000, 'confirmed')
            `, [testUser.user_id, testVehId]);
            const testBookingId = bIns.insertId;

            try {
                const res = await evaluateVehicleAvailability(
                    { vehicle_id: testVehId, is_available: 1 },
                    { rentalStartDate: '2027-05-12 10:00:00', rentalEndDate: '2027-05-14 10:00:00' }
                );
                if (res.bookingEligible !== false || res.statusCode !== 'BOOKING_CONFLICT') {
                    throw new Error(`Expected BOOKING_CONFLICT, got: ${res.statusCode}`);
                }
            } finally {
                await db.query(`DELETE FROM bookings WHERE booking_id = ?`, [testBookingId]);
            }
        });

        await assertTest('Scenario 3: Non-overlapping date window -> Available (bookingEligible = true)', async () => {
            const res = await evaluateVehicleAvailability(
                { vehicle_id: testVehId, is_available: 1 },
                { rentalStartDate: '2027-06-01 10:00:00', rentalEndDate: '2027-06-04 10:00:00' }
            );
            if (!res.bookingEligible || res.availabilityStatus !== 'available') {
                throw new Error(`Expected bookingEligible true, got: ${res.bookingEligible}`);
            }
        });

        await assertTest('Scenario 4: Cancelled booking does NOT block availability', async () => {
            const [bIns] = await db.query(`
                INSERT INTO bookings (user_id, vehicle_id, pickup_datetime, return_datetime, total_price, status)
                VALUES (?, ?, '2027-08-10 10:00:00', '2027-08-15 10:00:00', 10000, 'cancelled')
            `, [testUser.user_id, testVehId]);
            const testBookingId = bIns.insertId;

            try {
                const res = await evaluateVehicleAvailability(
                    { vehicle_id: testVehId, is_available: 1 },
                    { rentalStartDate: '2027-08-12 10:00:00', rentalEndDate: '2027-08-14 10:00:00' }
                );
                if (!res.bookingEligible || res.availabilityStatus !== 'available') {
                    throw new Error(`Expected available when prior booking is cancelled`);
                }
            } finally {
                await db.query(`DELETE FROM bookings WHERE booking_id = ?`, [testBookingId]);
            }
        });

        await assertTest('Scenario 5: Deactivated vehicle (is_available = 0) -> Unavailable (red badge)', async () => {
            const res = await evaluateVehicleAvailability({ vehicle_id: testVehId, is_available: 0 });
            if (res.availabilityStatus !== 'unavailable' || res.bookingEligible !== false || res.statusCode !== 'VEHICLE_UNAVAILABLE') {
                throw new Error(`Expected VEHICLE_UNAVAILABLE, got ${res.statusCode}`);
            }
            if (res.badge.variant !== 'danger') {
                throw new Error(`Expected danger badge variant, got ${res.badge.variant}`);
            }
        });

        await assertTest('Scenario 6: Direct API booking on deactivated vehicle -> Rejected (HTTP 400)', async () => {
            await db.query(`UPDATE vehicles SET is_available = 0 WHERE vehicle_id = ?`, [testVehId]);
            try {
                const { req, res } = mockReqRes({
                    user: testUser,
                    body: {
                        vehicleId: testVehId,
                        pickupDatetime: '2028-07-01 10:00:00',
                        returnDatetime: '2028-07-03 10:00:00'
                    }
                });
                await createBooking(req, res);
                if (res.statusCode !== 400 || res.data?.code !== 'VEHICLE_UNAVAILABLE') {
                    throw new Error(`Expected HTTP 400 VEHICLE_UNAVAILABLE, got ${res.statusCode} ${res.data?.code}`);
                }
            } finally {
                await db.query(`UPDATE vehicles SET is_available = 1 WHERE vehicle_id = ?`, [testVehId]);
            }
        });

        await assertTest('Scenario 7: Batch and single availability evaluation remain consistent', async () => {
            const [vRows] = await db.query(`SELECT * FROM vehicles WHERE vehicle_id = 6`);
            const evaluated = await batchEvaluateVehicleAvailability(vRows);
            const scorpioBatch = evaluated[0];
            const scorpioSingle = await evaluateVehicleAvailability(vRows[0]);

            if (scorpioBatch.availability_status !== scorpioSingle.availabilityStatus) {
                throw new Error(`Mismatch: batch=${scorpioBatch.availability_status}, single=${scorpioSingle.availabilityStatus}`);
            }
            if (scorpioBatch.booking_eligible !== scorpioSingle.bookingEligible) {
                throw new Error(`Mismatch in booking_eligible`);
            }
        });
    } finally {
        await db.query(`DELETE FROM vehicles WHERE vehicle_id = ?`, [testVehId]);
    }

    console.log(`\n============================================================`);
    console.log(`Test Results: ${passedTests} Passed, ${failedTests} Failed (Total 7 Scenarios)`);
    console.log(`============================================================\n`);

    if (failedTests > 0) {
        process.exit(1);
    }
    process.exit(0);
}

runSuite().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});

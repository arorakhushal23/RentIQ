/**
 * Central Vehicle Availability & Booking Eligibility Helper
 *
 * File: backend/utils/vehicleAvailabilityHelper.js
 *
 * SINGLE SOURCE OF TRUTH for vehicle availability and booking eligibility
 * across the entire RentIQ application (Admin Vehicle List, Customer Vehicle
 * Catalog, Vehicle Details Page, Booking Availability Checks, and Booking Creation).
 *
 * Availability States:
 * 1. 'available' (Available - Green badge)
 *    - Vehicle is operational (is_available = 1).
 *    - No overlapping active/confirmed/pending booking (if rental dates provided).
 *
 * 2. 'unavailable' (Unavailable - Red badge)
 *    - Vehicle manually deactivated by administrator (is_available = 0).
 *    - Or vehicle has an overlapping confirmed/active/pending booking for requested dates.
 */

const db = require('../config/db');

/**
 * Evaluates full availability for a single vehicle record.
 * @param {Object} vehicle - DB row from `vehicles` (must include vehicle_id and is_available)
 * @param {Object} options - Optional overrides:
 *   - conn: MySQL connection/transaction handle
 *   - rentalStartDate: Optional ISO/MySQL datetime string for date-conflict validation
 *   - rentalEndDate: Optional ISO/MySQL datetime string for date-conflict validation
 */
async function evaluateVehicleAvailability(vehicle, options = {}) {
    const runner = options.conn || db;
    const vehicleId = Number(vehicle.vehicle_id);

    const isOperational =
        vehicle.is_available === true ||
        vehicle.is_available === 1 ||
        vehicle.is_available === '1';
    const operationalStatus = isOperational ? 'active' : 'inactive';

    const reasons = [];

    // Date-specific booking overlap checks
    let hasOverlappingBooking = false;

    if (options.rentalStartDate && options.rentalEndDate) {
        const [overlaps] = await runner.query(
            `SELECT booking_id
             FROM bookings
             WHERE vehicle_id = ?
               AND status IN ('pending', 'confirmed', 'active')
               AND pickup_datetime < ?
               AND return_datetime > ?
             LIMIT 1`,
            [vehicleId, options.rentalEndDate, options.rentalStartDate]
        );
        hasOverlappingBooking = overlaps.length > 0;
    }

    let availabilityStatus = 'available';
    let statusCode = 'AVAILABLE';
    let displayReason = 'Vehicle is active and ready for rental';
    let customerMessage = 'Available for rental';
    let badgeText = 'Available';
    let badgeVariant = 'success';
    let badgeClass = 'is-available';

    if (!isOperational) {
        availabilityStatus = 'unavailable';
        statusCode = 'VEHICLE_UNAVAILABLE';
        displayReason = 'Vehicle is manually deactivated';
        customerMessage = 'This vehicle is currently unavailable for rental. Please choose another vehicle.';
        badgeText = 'Unavailable';
        badgeVariant = 'danger';
        badgeClass = 'is-unavailable';
        reasons.push('Vehicle is manually deactivated by administrator');
    } else if (hasOverlappingBooking) {
        availabilityStatus = 'unavailable';
        statusCode = 'BOOKING_CONFLICT';
        displayReason = 'Vehicle has an overlapping booking';
        customerMessage = 'Vehicle is already booked for the selected dates/times. Please choose different times or another vehicle.';
        badgeText = 'Unavailable';
        badgeVariant = 'danger';
        badgeClass = 'is-unavailable';
        reasons.push('Vehicle is already booked for the selected dates/times');
    }

    const bookingEligible = isOperational && !hasOverlappingBooking;

    return {
        vehicleId,
        operationalStatus,
        bookingEligible,
        availabilityStatus,
        statusCode,
        badge: {
            text: badgeText,
            variant: badgeVariant,
            className: badgeClass
        },
        reasons,
        displayReason,
        customerMessage
    };
}

/**
 * Batch evaluates availability for multiple vehicles.
 */
async function batchEvaluateVehicleAvailability(vehicles, options = {}) {
    if (!Array.isArray(vehicles) || vehicles.length === 0) {
        return [];
    }

    const enriched = [];
    for (const vehicle of vehicles) {
        const evalResult = await evaluateVehicleAvailability(vehicle, options);

        enriched.push({
            ...vehicle,
            operational_status: evalResult.operationalStatus,
            booking_eligible: evalResult.bookingEligible,
            availability_status: evalResult.availabilityStatus,
            availability_code: evalResult.statusCode,
            availability_reason: evalResult.displayReason,
            customer_message: evalResult.customerMessage,
            availability_badge: evalResult.badge,
            operational_is_available: evalResult.operationalStatus === 'active',
            is_available: evalResult.bookingEligible,
            unavailability_reason: !evalResult.bookingEligible ? evalResult.displayReason : null,
            unavailability_code: !evalResult.bookingEligible ? evalResult.statusCode : null
        });
    }

    return enriched;
}

module.exports = {
    evaluateVehicleAvailability,
    batchEvaluateVehicleAvailability
};

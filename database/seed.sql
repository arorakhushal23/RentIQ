-- ============================================================================
-- RentIQ Vehicle Rental Platform — Clean Development Seed Data
-- Safe to run multiple times (idempotent; uses ON DUPLICATE KEY UPDATE).
-- Does NOT create fake customer accounts, fake licences, or fake RC/insurance
-- verification records.
-- Use `node backend/scripts/createAdmin.js` to provision an admin account.
-- ============================================================================

USE rentiq;

-- ----------------------------------------------------------------------------
-- 1. Vehicle Categories (including Sports category)
-- ----------------------------------------------------------------------------
INSERT INTO categories (name) VALUES
    ('Hatchback'),
    ('Sedan'),
    ('SUV'),
    ('Bike'),
    ('Scooter'),
    ('EV'),
    ('MUV'),
    ('Luxury'),
    ('Sports'),
    ('Other')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- ----------------------------------------------------------------------------
-- 2. Sample Development Vehicles (Idempotent via unique registration_number)
-- ----------------------------------------------------------------------------
INSERT INTO vehicles (
    category_id, name, brand, model, manufacturing_year, vehicle_color,
    registration_number, registration_state, fuel_type, mileage,
    engine_capacity, description, doors, boot_space, max_passengers,
    seating_capacity, transmission, price_per_day, is_available, image_url
) VALUES
    (
        (SELECT category_id FROM categories WHERE name = 'Hatchback'),
        'Swift', 'Maruti Suzuki', 'VXi', 2023, 'Silky Silver',
        'DL01AB1001', 'Delhi', 'petrol', '22.3 km/l', '1197 cc',
        'Fuel-efficient and nimble hatchback ideal for city commutes and weekend drives.',
        4, '268 Litres', 5, 5, 'manual', 1800.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Hatchback'),
        'i20', 'Hyundai', 'Asta (O)', 2023, 'Polar White',
        'DL01AB1002', 'Delhi', 'petrol', '20.0 km/l', '1197 cc',
        'Premium hatchback with automatic transmission, digital cluster, and sunroof.',
        4, '311 Litres', 5, 5, 'automatic', 2200.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Sedan'),
        'City', 'Honda', 'ZX CVT', 2024, 'Golden Brown Metallic',
        'HR26BC2003', 'Haryana', 'petrol', '18.4 km/l', '1498 cc i-VTEC',
        'Spacious executive sedan offering highway stability and plush seating.',
        4, '506 Litres', 5, 5, 'automatic', 2600.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Sedan'),
        'Verna', 'Hyundai', 'SX (O) Turbo', 2024, 'Abyss Black',
        'HR26BC2004', 'Haryana', 'petrol', '18.6 km/l', '1482 cc Turbo GDi',
        'Sporty turbo sedan featuring ventilated seats and dual cockpit displays.',
        4, '528 Litres', 5, 5, 'automatic', 2800.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'SUV'),
        'Creta', 'Hyundai', 'SX Tech', 2024, 'Titan Grey',
        'UP16CD3005', 'Uttar Pradesh', 'diesel', '19.1 km/l', '1493 cc CRDi',
        'Popular compact SUV equipped with panoramic sunroof and connected car tech.',
        5, '433 Litres', 5, 5, 'automatic', 3200.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'SUV'),
        'Scorpio', 'Mahindra', 'Z8L 4x4', 2023, 'Napoli Black',
        'UP16CD3006', 'Uttar Pradesh', 'diesel', '15.2 km/l', '2184 cc mHawk',
        'Rugged 7-seater SUV built for family journeys and tough terrain.',
        5, '460 Litres', 7, 7, 'manual', 3500.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Bike'),
        'Classic 350', 'Royal Enfield', 'Signals Edition', 2023, 'Desert Sand',
        'DL04EF4007', 'Delhi', 'petrol', '35.0 km/l', '349 cc J-Series',
        'Retro cruiser motorcycle built for comfortable highway cruising.',
        0, 'None', 2, 2, 'manual', 900.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Scooter'),
        'Activa', 'Honda', '6G Premium', 2023, 'Pearl Siren Blue',
        'DL07GH5009', 'Delhi', 'petrol', '50.0 km/l', '109.5 cc eSP',
        'Convenient automatic scooter ideal for quick urban errands.',
        0, '18 Litres Underseat', 2, 2, 'automatic', 500.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'EV'),
        'Nexon EV', 'Tata', 'Empowered Plus LR', 2024, 'Pristine White',
        'DL01JK6010', 'Delhi', 'electric', '465 km/charge', '143 hp PMSM',
        'Zero-emission electric SUV with fast charging and quiet cabin.',
        5, '350 Litres', 5, 5, 'automatic', 3000.00, TRUE, NULL
    ),
    (
        (SELECT category_id FROM categories WHERE name = 'Sports'),
        'BMW M340i', 'BMW', 'xDrive', 2024, 'Tanzanite Blue',
        'PB42C8528', 'Punjab', 'petrol', '13.0 km/l', '2998 cc TwinPower Turbo',
        'High-performance sports sedan delivering twin-turbo power and precision handling.',
        4, '480 Litres', 4, 4, 'automatic', 5000.00, TRUE, NULL
    )
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    brand = VALUES(brand),
    price_per_day = VALUES(price_per_day);

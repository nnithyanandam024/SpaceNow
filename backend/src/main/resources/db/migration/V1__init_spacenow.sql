CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    phone VARCHAR(32),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('USER', 'STAFF', 'ADMIN')),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE venues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    address TEXT,
    city VARCHAR(80) NOT NULL DEFAULT 'Sathyamangalam',
    location GEOGRAPHY(Point, 4326) NOT NULL,
    base_hourly_rate NUMERIC(10, 2) NOT NULL DEFAULT 30.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id UUID NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    code VARCHAR(24) NOT NULL,
    resource_type VARCHAR(24) NOT NULL CHECK (resource_type IN ('PARKING', 'EV_CHARGER', 'DESK')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'HELD', 'OCCUPIED', 'MAINTENANCE')),
    version INT NOT NULL DEFAULT 0,
    UNIQUE (venue_id, code)
);

CREATE TABLE bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_code VARCHAR(24) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    resource_id UUID NOT NULL REFERENCES resources(id),
    vehicle_number VARCHAR(32),
    booking_type VARCHAR(24) NOT NULL DEFAULT 'ONLINE' CHECK (booking_type IN ('ONLINE', 'MANUAL_SPOT')),
    idempotency_key VARCHAR(80) UNIQUE,
    time_range TSTZRANGE NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED'
        CHECK (status IN ('HELD', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED')),
    qr_signature VARCHAR(128) NOT NULL,
    actual_check_in TIMESTAMPTZ,
    actual_check_out TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    EXCLUDE USING gist (
        resource_id WITH =,
        time_range WITH &&
    ) WHERE (status IN ('HELD', 'CONFIRMED', 'CHECKED_IN'))
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    amount NUMERIC(10, 2) NOT NULL,
    payment_method VARCHAR(24) NOT NULL,
    payment_status VARCHAR(24) NOT NULL,
    transaction_id VARCHAR(64) UNIQUE NOT NULL,
    collected_by_staff_id UUID REFERENCES users(id),
    paid_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE verification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
    verified_by_staff_id UUID REFERENCES users(id),
    action VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL,
    remarks VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_venues_location ON venues USING GIST (location);
CREATE INDEX idx_resources_venue_type ON resources (venue_id, resource_type);
CREATE INDEX idx_bookings_user ON bookings (user_id, created_at DESC);
CREATE INDEX idx_verification_logs_created ON verification_logs (created_at DESC);

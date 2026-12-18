-- Seed Venues around Sathyamangalam / BIT Campus
INSERT INTO venues (id, name, address, city, location, base_hourly_rate)
VALUES
    ('11111111-1111-1111-1111-111111111101', 'BIT College Campus Hub', 'Bannari Amman Institute of Technology, Sathyamangalam', 'Sathyamangalam', ST_SetSRID(ST_MakePoint(77.2764, 11.4967), 4326)::geography, 20.00),
    ('11111111-1111-1111-1111-111111111102', 'Sathyamangalam Bus Stand Plaza', 'Bus Stand Main Rd, Sathyamangalam', 'Sathyamangalam', ST_SetSRID(ST_MakePoint(77.2444, 11.5034), 4326)::geography, 30.00),
    ('11111111-1111-1111-1111-111111111103', 'Bannari Amman Temple Complex', 'NH-209 Bannari, Sathyamangalam', 'Sathyamangalam', ST_SetSRID(ST_MakePoint(77.2882, 11.5471), 4326)::geography, 40.00)
ON CONFLICT DO NOTHING;

-- Seed Multi-Asset Resources (PARKING, EV_CHARGER, DESK) for BIT College Campus Hub
INSERT INTO resources (id, venue_id, code, resource_type, metadata, status)
VALUES
    ('22222222-2222-2222-2222-222222222101', '11111111-1111-1111-1111-111111111101', 'A-101', 'PARKING', '{"floor":"Ground","covered":true}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222102', '11111111-1111-1111-1111-111111111101', 'A-102', 'PARKING', '{"floor":"Ground","covered":true}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222103', '11111111-1111-1111-1111-111111111101', 'A-103', 'PARKING', '{"floor":"Ground","covered":false}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222104', '11111111-1111-1111-1111-111111111101', 'EV-01', 'EV_CHARGER', '{"floor":"B1","charger_kw":22,"connector":"Type2"}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222105', '11111111-1111-1111-1111-111111111101', 'EV-02', 'EV_CHARGER', '{"floor":"B1","charger_kw":50,"connector":"CCS2"}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222106', '11111111-1111-1111-1111-111111111101', 'DESK-01', 'DESK', '{"floor":"2F","zone":"Quiet Study","power_outlet":true}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222107', '11111111-1111-1111-1111-111111111101', 'DESK-02', 'DESK', '{"floor":"2F","zone":"Quiet Study","power_outlet":true}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111102', 'B-101', 'PARKING', '{"floor":"Ground","covered":true}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111102', 'EV-11', 'EV_CHARGER', '{"floor":"Ground","charger_kw":22,"connector":"Type2"}', 'AVAILABLE'),
    ('22222222-2222-2222-2222-222222222301', '11111111-1111-1111-1111-111111111103', 'C-101', 'PARKING', '{"floor":"Open Lot","covered":false}', 'AVAILABLE')
ON CONFLICT DO NOTHING;

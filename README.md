# ParkNow (SpaceNow) - Smart Parking and Multi-Asset Space Reservation System

**ParkNow** is a full-stack mobile and backend platform for real-time discovery, reservation, access verification, and facility management across **Parking Bays**, **EV Charging Stations**, and **Coworking / Study Desks**.

The system pairs a cross-platform **React Native** client (User, Staff, and Admin workspaces) with a **Java 21 + Spring Boot 3.4** backend backed by **PostgreSQL + PostGIS**, **Redis**, and **Flyway**, alongside **OpenStreetMap (Leaflet)** and **OSRM** for mapping and turn-by-turn routing.

---

## Table of Contents

- [Key Capabilities](#key-capabilities)
- [Architecture and Tech Stack](#architecture-and-tech-stack)
- [Concurrency and Security Design](#concurrency-and-security-design)
- [System Roles and Workflows](#system-roles-and-workflows)
- [Database Schema](#database-schema)
- [API Endpoints](#api-endpoints)
- [Project Structure](#project-structure)
- [Local Setup and Running](#local-setup-and-running)
- [Testing](#testing)
- [License](#license)

---

## Key Capabilities

### 1. Client / User Workspace
- **Geospatial Venue Discovery:** Interactive OpenStreetMap (Leaflet via `react-native-webview`) interface powered by PostGIS `ST_DWithin` radius queries and asset-type filtering (`ALL`, `PARKING`, `EV_CHARGER`, `DESK`).
- **Time-Window Resource Selection:** Live availability matrix querying non-overlapping `tstzrange` bookings for the requested schedule, displaying resource metadata (floor level, covered status, EV charger kW rating, study zone).
- **Hold-and-Confirm Checkout:** Acquires a 10-minute Redis temporary hold before payment confirmation, backed by idempotent checkout (`Idempotency-Key`) and server-side pricing.
- **Cryptographic Digital Pass:** Generates QR passes (`SN-XXXXXX`) signed with HMAC-SHA256, with reservation cancellation, refund status updates, and native pass sharing.
- **Turn-by-Turn Navigation:** Embedded Leaflet map consuming HTTPS OSRM driving polylines, live GPS tracking, distance, duration, and next-maneuver instructions.
- **Booking History:** Filterable booking ledger (`Upcoming`, `Completed`, `Cancelled`) synced with `/api/bookings/me`.

### 2. Staff / Gate Attendant Workspace
- **Operations Dashboard:** Live venue occupancy summary and recent booking/gate activity feed.
- **Camera QR Scanner:** Built-in barcode/QR scanner (`react-native-camera-kit`) verifying HMAC-SHA256 pass signatures and arrival windows (+/- 30-minute early buffer), transitioning `CONFIRMED -> CHECKED_IN -> COMPLETED` and routing invalid or tampered passes to `FailedVerification`.
- **Walk-In Spot Booking:** On-site reservation creation (`/api/staff/manual-booking`) with immediate check-in and cash/digital payment recording.
- **Active Bookings Management:** Searchable reservation list with direct check-in and check-out actions.

### 3. Admin / Management Workspace
- **System Analytics:** Real-time metrics for venues, total/available/occupied resources, booking volume, revenue, and audit logs.
- **Venue and Resource Inventory:** Register venues with geospatial coordinates, create multi-asset resources (`PARKING`, `EV_CHARGER`, `DESK`), toggle operational status (`AVAILABLE`, `OCCUPIED`, `MAINTENANCE`), or remove resources.
- **Staff Workforce Administration:** Register and list staff accounts (`STAFF` role).

---

## Architecture and Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Mobile Frontend** | React Native `0.86.2`, React `19.2.3`, TypeScript `5.8` | Cross-platform iOS and Android client |
| **Backend API** | Java 21, Spring Boot `3.4.5`, Spring Security | Stateless REST API, RBAC, and business logic |
| **Database & Spatial** | PostgreSQL 16 + PostGIS `3.4` + `btree_gist`, Flyway | Geospatial queries, JSONB metadata, `tstzrange` exclusions |
| **Distributed Locking** | Redis 7 + Atomic Lua Scripts | 10-minute temporary resource holds |
| **Authentication & QR** | BCrypt, JJWT `0.12.6` (JWT), HMAC-SHA256 | Token auth and tamper-proof gate passes |
| **Maps & Routing** | Leaflet (`react-native-webview`), OpenStreetMap, OSRM, Photon | Free map rendering, geocoding, and driving routes |
| **Camera & QR** | `react-native-camera-kit`, `react-native-qrcode-svg` | Gate QR scanning and vector pass rendering |
| **API Docs** | SpringDoc OpenAPI (`swagger-ui`) | Interactive API specification |

---

## Concurrency and Security Design

1. **Three-Layer Double-Booking Prevention:**
   - **Redis Atomic Hold:** Lua scripts on `spacenow:holds:{resourceId}` expire stale entries and reject overlapping holds with `409 Conflict`.
   - **JPA Optimistic Locking:** `ResourceEntity` carries `@Version` (`OPTIMISTIC_FORCE_INCREMENT`), failing concurrent checkout commits with `409 Conflict`.
   - **Database Exclusion Constraint:** `bookings` enforces `EXCLUDE USING gist (resource_id WITH =, time_range WITH &&) WHERE (status IN ('HELD', 'CONFIRMED', 'CHECKED_IN'))`.
2. **Idempotent Checkout:** `POST /api/bookings/confirm` accepts an `Idempotency-Key` header so duplicate client retries return the original booking without double-charging.
3. **HMAC-SHA256 Pass Verification:** Gate passes are signed server-side over `bookingCode|resourceId|startEpoch|endEpoch` and verified in constant time (`MessageDigest.isEqual`) during gate scans.
4. **Async Post-Commit Audit Pipeline:** `BookingEventListener` handles `BookingConfirmedEvent` via `@Async` + `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` off the request thread.

---

## System Roles and Workflows

```text
                        +-----------------------------+
                        |  ParkNow / SpaceNow System  |
                        +--------------+--------------+
                                       |
        +------------------------------+------------------------------+
        |                              |                              |
  [USER Role]                    [STAFF Role]                   [ADMIN Role]
  - Nearby PostGIS Search        - Live Occupancy Feed          - Revenue & Audit Metrics
  - Multi-Asset Filtering        - HMAC QR Gate Scanner         - Venue Registration
  - 10-Min Redis Slot Hold       - Entry / Exit Transitions     - Multi-Asset Resource CRUD
  - Idempotent Payment           - Walk-In Manual Booking       - Staff Account Provisioning
  - OSRM Route Navigation
```

---

## Database Schema

Managed via Flyway migrations in `backend/src/main/resources/db/migration/`:

1. **`users`**: UUID primary key, full name, unique email, phone, BCrypt `password_hash`, `role` (`USER`, `STAFF`, `ADMIN`), and status.
2. **`venues`**: Name, address, city, `GEOGRAPHY(Point, 4326)` with GIST spatial index, and `base_hourly_rate`.
3. **`resources`**: Venue reference, code (`A-101`, `EV-01`, `DESK-01`), `resource_type` (`PARKING`, `EV_CHARGER`, `DESK`), `metadata JSONB`, `status`, and `@Version`.
4. **`bookings`**: Unique `booking_code`, `idempotency_key`, `time_range TSTZRANGE`, `amount`, `status`, `qr_signature`, and GiST exclusion constraint.
5. **`payments`**: Payment method, status, `transaction_id`, amount, and optional `collected_by_staff_id`.
6. **`verification_logs`**: Gate scan and cancellation audit records (`ENTRY_SCAN`, `EXIT_SCAN`, `MANUAL_SPOT`, `BOOKING_CONFIRMED`, `SLOT_CANCELLED`).

---

## API Endpoints

Swagger UI is exposed at `http://localhost:8080/swagger-ui.html` when the API container is running.

- **Authentication (`/api/auth`)**
  - `POST /api/auth/register` - Register a `USER` account and return JWT
  - `POST /api/auth/login` - Authenticate and return JWT + user profile
- **Venues & Discovery (`/api/venues`)**
  - `GET /api/venues/nearby?lat=&lng=&radiusKm=&type=` - PostGIS radius search with optional `PARKING | EV_CHARGER | DESK` filter
  - `GET /api/venues/{venueId}` - Venue details and live capacity counts
  - `GET /api/venues/{venueId}/resources?start=&end=&type=` - Time-window resource availability
- **Bookings (`/api/bookings`, authenticated)**
  - `POST /api/bookings/hold` - Acquire 10-minute Redis hold
  - `POST /api/bookings/confirm` - Confirm booking with optional `Idempotency-Key`
  - `GET /api/bookings/me` - List authenticated user's bookings
  - `POST /api/bookings/{bookingId}/cancel` - Cancel reservation and mark payment refunded
- **Staff Operations (`/api/staff`, `STAFF` or `ADMIN`)**
  - `POST /api/staff/verify-qr` - Validate HMAC signature and transition entry/exit state
  - `POST /api/staff/manual-booking` - Create walk-in booking and record payment
  - `GET /api/staff/bookings` - List recent bookings
  - `POST /api/staff/bookings/{bookingId}/check-in` | `/check-out` - Manual gate transitions
- **Administration (`/api/admin`, `ADMIN`)**
  - `GET /api/admin/dashboard` - Aggregate metrics (venues, resources, bookings, revenue)
  - `GET /api/admin/logs` - Recent verification audit logs
  - `POST /api/admin/venues` - Create venue
  - `POST /api/admin/resources`, `PATCH /api/admin/resources/{id}/status`, `DELETE /api/admin/resources/{id}` - Resource CRUD
  - `GET /api/admin/staff`, `POST /api/admin/staff` - Staff account management

---

## Project Structure

```text
ParkNow/
├── App.tsx                                # Application root and workspace routing
├── package.json                           # React Native dependencies and scripts
├── src/
│   ├── config/
│   │   └── api.js                         # Backend API base URL (Android 10.0.2.2 / iOS localhost)
│   ├── services/
│   │   ├── apiClient.js                   # Authenticated fetch wrapper and AsyncStorage session
│   │   ├── authService.js                 # Login, registration, and logout
│   │   ├── parkingService.js              # PostGIS venue and resource availability calls
│   │   ├── bookingService.js              # Hold, idempotent confirm, history, and cancel
│   │   ├── staffService.js                # HMAC QR verification, manual booking, check-in/out
│   │   ├── adminService.js                # Dashboard metrics, audit logs, resource/staff CRUD
│   │   ├── leafletMapService.js           # Leaflet HTML builder for map and navigation WebViews
│   │   ├── locationService.js             # Device GPS permissions and Haversine helper
│   │   ├── osmMapService.js               # Photon geocoding and HTTPS OSRM routing client
│   │   └── realtimeService.js             # Polling refresh adapter
│   └── Component/
│       ├── Admin/                         # DashBoard, SlotManagement, StaffManagement, Profile
│       ├── Staff/                         # dashboard, BookingsList, ManualBooking, QRScanner, etc.
│       ├── User/                          # Home, Search, ParkingDetail, ConfirmBooking,
│       │                                  # SlotSelection, Payment, BookingSuccess, BookingPass,
│       │                                  # Navigation, BookingsScreen, ProfileScreen
│       ├── Common/                        # WorkspaceSwitcher
│       ├── Login/                         # Unified role login screen
│       └── Opening_page/                  # Onboarding splash screen
├── backend/
│   ├── docker-compose.yml                 # PostGIS 16-3.4, Redis 7, and Spring Boot API
│   ├── Dockerfile                         # Multi-stage Maven / Java 21 container build
│   ├── pom.xml                            # Spring Boot 3.4.5 dependencies
│   └── src/
│       ├── main/java/com/spacenow/        # config, controller, domain, dto, exception, repository,
│       │                                  # security, service
│       ├── main/resources/
│       │   ├── application.yml
│       │   └── db/migration/              # V1__init_spacenow.sql, V2__seed_spacenow.sql
│       └── test/java/com/spacenow/        # HmacQrServiceTest, BookingConcurrencyIntegrationTest
└── Documentation & Screenshots/           # Project SRS, database diagrams, and UI screenshots
```

---

## Local Setup and Running

### Prerequisites
- **Backend:** Docker Desktop (with Compose), or Java 21 + Maven
- **Mobile:** Node.js >= `22.11.0`, JDK 17+, Android Studio (Android) or Xcode + CocoaPods (iOS)

### 1. Start the Backend Stack
```bash
cd backend
docker compose up -d --build
```
Services started:
- PostgreSQL + PostGIS on `localhost:5432` (`spacenow` / `spacenow`)
- Redis on `localhost:6379`
- SpaceNow Spring Boot API on `http://localhost:8080`

Seeded Demo Accounts (`DemoDataSeeder`):
- **User:** `john@gmail.com` / `user123`
- **Staff:** `marcus@parknow.com` / `staff123`
- **Admin:** `admin@parknow.com` / `admin123`

### 2. Start the React Native Client
```bash
npm install
# iOS only (macOS):
cd ios && pod install && cd ..

npm start
```
In a separate terminal:
```bash
npm run android
# or on macOS:
npm run ios
```

---

## Testing

### Backend Integration and Unit Tests
Ensure `postgres` and `redis` containers are running (`docker compose up -d postgres redis --wait` inside `backend/`), then run:
```bash
mvn test
```
Test coverage includes:
- `BookingConcurrencyIntegrationTest`: PostGIS `ST_DWithin` radius and `EV_CHARGER`/`DESK` filtering, 4-thread concurrent `confirmBooking` race (1 winner, 3 conflicts), Redis overlapping hold rejection, `Idempotency-Key` replay, and Staff HMAC QR verification.
- `HmacQrServiceTest`: HMAC-SHA256 signing and tamper rejection.

### Frontend TypeScript and Lint Checks
```bash
npx tsc --noEmit
npm run lint
```

---

## License

Developed by **Team DEVNEST**. All rights reserved.

# ParkNow - Smart Parking Management System

**ParkNow** is a modern, full-stack cross-platform mobile solution for real-time smart parking spot discovery, booking, slot allocation, ticket verification, and administrative management. Powered by **React Native**, **Supabase PostgreSQL**, **Supabase Realtime**, **OpenStreetMap (Leaflet)**, and **QR Code** integration.

---

## 📋 Table of Contents

- [Key Features](#-key-features)
- [Architecture & Tech Stack](#-architecture--tech-stack)
- [System Roles & Workflows](#-system-roles--workflows)
- [Database Schema](#-database-schema)
- [Project Directory Structure](#-project-directory-structure)
- [Real-Time Synchronisation](#-real-time-synchronisation)
- [Installation & Setup](#-installation--setup)
- [Environment Configuration](#-environment-configuration)
- [License](#-license)

---

## 🌟 Key Features

### 👤 1. Client / User Module
* **Map & GPS Discovery:** Interactive OpenStreetMap (OSM/Leaflet) interface displaying nearby parking hubs with real-time distance calculation (Haversine algorithm).
* **Live Slot Selection:** Dynamic slot grid matrix supporting floor selection, slot filtering (Standard, EV Charging, Handicapped), and real-time status indicators (Available, Occupied, Reserved).
* **Seamless Booking & Payments:** Multi-tier reservation flow with start/end time selection, dynamic pricing calculation, and multi-option payment gateway (UPI, Credit/Debit Cards, Cash).
* **Digital Pass & QR Code Generation:** Instant generation of vector QR code passes (`PN-BK-XXXXX`) containing booking metadata, start/end timestamps, and vehicle details.
* **Turn-by-Turn GPS Navigation:** Embedded map navigation routing users from their current location directly to the selected parking spot.
* **Booking History & Profile Management:** Complete user history tracking active, completed, and cancelled bookings.

### 👮 2. Staff / Gate Attendant Module
* **Live Operations Dashboard:** Real-time metrics showing total capacity, available vs occupied spots, today's revenue, and live activity stream.
* **Camera QR Scanner:** Built-in camera scanner powered by `react-native-camera-kit` to scan user digital passes at entry/exit gates.
* **Smart Ticket Verification Logic:** Automated time window verification (+/- 30 min buffer), status enforcement (`CONFIRMED` ➔ `CHECKED_IN` ➔ `COMPLETED`), and automated logging into `verification_logs`.
* **Walk-in / Manual Spot Booking:** Create on-the-spot cash bookings for walk-in customers without prior online reservations.
* **License Plate Lookup:** Fallback search by vehicle registration number or ticket code.

### 🛡️ 3. Admin / Management Module
* **High-Level Analytics Dashboard:** Comprehensive view of system-wide slot occupancy ratios, daily revenue, and active staff counts.
* **Parking Slot Management:** Add, update, configure, or set maintenance status for individual parking slots across multiple floor levels and locations.
* **Staff Workforce Management:** Register new staff accounts, assign shifts (Morning, Evening, Night), and track employment status.
* **Live Role/Workspace Switcher:** Instant workspace toggle between Client, Staff, and Admin views for demonstration and testing.

---

## 🏗️ Architecture & Tech Stack

| Domain | Technology / Library | Purpose |
| :--- | :--- | :--- |
| **Frontend Framework** | React Native (v0.86.2) / React (v19.2.3) | Cross-platform mobile development |
| **State & Navigation** | React Hooks & State Management | Lightweight, high-performance UI flow |
| **Backend & Database** | Supabase PostgreSQL (`@supabase/supabase-js` v2.111) | Database persistence & auth management |
| **Realtime Sync** | Supabase Realtime Channels (`postgres_changes`) | Instant multi-device state synchronization |
| **Location & Maps** | `react-native-webview`, OpenStreetMap (Leaflet JS), `react-native-maps` | Interactive maps, route plotting, GPS tracking |
| **QR Code & Camera** | `react-native-camera-kit`, `react-native-qrcode-svg` | Camera QR scanning and QR code pass generation |
| **Local Storage** | `@react-native-async-storage/async-storage` | Session persistence and offline state caching |
| **Icons & Design** | `react-native-vector-icons` (Feather), Custom Theme System | Consistent UI components & styling |

---

## 👥 System Roles & Workflows

```
                           +------------------------+
                           |     ParkNow System     |
                           +-----------+------------+
                                       |
        +------------------------------+------------------------------+
        |                              |                              |
  [User Role]                    [Staff Role]                   [Admin Role]
  - Discover Parking             - Live Occupancy Feed          - Global System Analytics
  - Reserve Slots                - Scan QR Code at Gate         - Slot Matrix Configuration
  - Digital Pass & Payments      - Manual Walk-in Booking       - Staff Registration & Shift
  - Route Navigation             - Cash Payment Collection      - Live Workspace Switcher
```

---

## 💾 Database Schema

### Table Entities & Relationships

1. **`roles`**: Stores defined user privileges (`ADMIN`, `STAFF`, `USER`).
2. **`users`**: User profiles containing credentials, phone numbers, and foreign key to `roles`.
3. **`staff_profiles`**: Work assignment, job title, shift schedule, and employment status linked to `users`.
4. **`parking_locations`**: Geo-located parking facilities (Latitude, Longitude, Address, Capacity, Rate).
5. **`parking_slots`**: Individual parking bays (Slot number, Floor level, Type, Status: `AVAILABLE`, `RESERVED`, `OCCUPIED`, `MAINTENANCE`).
6. **`vehicles`**: Customer vehicle records linked to `users` (License plate number, vehicle type).
7. **`bookings`**: Booking master records storing `booking_code`, `user_id`, `slot_id`, `start_time`, `end_time`, `status`, `total_amount`.
8. **`payments`**: Financial transaction log storing payment method (`UPI`, `CARD`, `CASH`), status, amount, and staff collector ID.
9. **`verification_logs`**: Gate scan event history detailing action (`ENTRY_SCAN`, `EXIT_SCAN`), staff ID, timestamps, and validation status.

---

## 📂 Project Directory Structure

```
ParkNow/
├── App.tsx                        # Master Application Entry & Workspace Switcher
├── index.js                       # React Native Entry Point
├── package.json                   # Project Dependencies & Build Scripts
├── src/
│   ├── Component/
│   │   ├── Admin/                 # Admin Dashboard, Slot Management, Staff Management
│   │   │   ├── DashBoard/
│   │   │   ├── Profile/
│   │   │   ├── SlotManagement/
│   │   │   └── StaffManagement/
│   │   ├── Staff/                 # Staff Dashboard, QR Scanner, Manual Booking, Verification
│   │   │   ├── bookingSuccess/
│   │   │   ├── bookingsList/
│   │   │   ├── collectPayment/
│   │   │   ├── dashboard/
│   │   │   ├── manualBooking/
│   │   │   ├── qr sacnner/
│   │   │   └── slotAssignment/
│   │   ├── User/                  # Client Discovery, Booking Flow, Pass, Navigation
│   │   │   ├── BookingPass/
│   │   │   ├── BookingSuccess/
│   │   │   ├── Bookings/
│   │   │   ├── ConfirmBooking/
│   │   │   ├── Home/
│   │   │   ├── Navigation/
│   │   │   ├── ParkingDetail/
│   │   │   ├── Payment/
│   │   │   ├── Profile/
│   │   │   ├── Search/
│   │   │   └── SlotSelection/
│   │   ├── Common/                # Role Workspace Switcher & Shared Elements
│   │   ├── Login/                 # Authentication & Registration UI
│   │   └── Opening_page/          # Splash & Welcome Screen
│   ├── config/
│   │   └── supabase.js            # Supabase Client Initialization & Persistence Setup
│   ├── services/
│   │   ├── adminService.js        # Admin Data Handlers
│   │   ├── authService.js         # Authentication Service
│   │   ├── bookingService.js      # Booking & Reservation Logic
│   │   ├── leafletMapService.js   # Leaflet Map Engine
│   │   ├── locationService.js     # Native GPS & Distance Utilities
│   │   ├── osmMapService.js       # OpenStreetMap Integration
│   │   ├── parkingService.js      # Slot & Location Operations
│   │   ├── realtimeService.js     # Supabase Realtime Channels
│   │   └── staffService.js        # Gate Staff & Verification Engine
│   └── theme.js                   # Color Palette & Typography Tokens
└── Documentation & Screenshots/   # Formal Documentation & Diagrams
```

---

## ⚡ Real-Time Synchronisation

ParkNow implements low-latency WebSocket channel listeners via `realtimeService.js`:

```javascript
// Example: Live Slot Status Listener
const slotsChannel = realtimeService.subscribeToSlots(locationId, (payload) => {
  if (payload.new.status === 'OCCUPIED') {
    // Automatically update available count & UI slot grid
  }
});
```

* **Instant Updates:** Slot status changes triggered by customer reservations or gate attendant check-ins reflect immediately across all connected client and staff applications.
* **Verification Activity Feed:** Gate scan events broadcast live log entries directly into the Staff and Admin dashboards.

---

## 🚀 Installation & Setup

### Prerequisites

* Node.js >= 22.11.0
* JDK 17+ & Android Studio (for Android build)
* Xcode & CocoaPods (for iOS build - macOS only)

### Step-by-Step Installation

1. **Clone the Repository:**
   ```bash
   git clone https://github.com/your-username/ParkNow.git
   cd ParkNow
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```

3. **iOS Pod Setup (macOS only):**
   ```bash
   cd ios && pod install && cd ..
   ```

4. **Start Metro Bundler:**
   ```bash
   npm start
   ```

5. **Run Application:**
   * **Android:** `npm run android`
   * **iOS:** `npm run ios`

---

## 📄 License

This project is developed by **Team DEVNEST**. All rights reserved.

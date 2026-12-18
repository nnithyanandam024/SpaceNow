import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  SafeAreaView,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Alert,
  ActivityIndicator,
  Share,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import QRCode from 'react-native-qrcode-svg';
import { styles } from './BookingPassStyles';
import { realtimeService } from '../../../services/realtimeService';
import { bookingService } from '../../../services/bookingService';

const BookingPass = ({ parking, slotId, bookingData = null, onBack, onNavigateToSlot }) => {
  const [dbBooking, setDbBooking] = useState(bookingData);

  const uniquePassIdRef = useRef(
    bookingData?.bookingCode ||
      bookingData?.booking_code ||
      `SN-PENDING`
  );
  const uniquePassId = dbBooking?.bookingCode || dbBooking?.booking_code || uniquePassIdRef.current;

  // 1. Refresh exact booking from Spring Boot /api/bookings/me
  useEffect(() => {
    let isMounted = true;
    async function fetchBookingFromApi() {
      try {
        const res = await bookingService.getMyBookings();
        if (res.success && Array.isArray(res.data) && res.data.length > 0 && isMounted) {
          const targetId = bookingData?.id || bookingData?.booking_id;
          const targetCode = bookingData?.bookingCode || bookingData?.booking_code;
          const matched =
            res.data.find((b) => (targetId && b.id === targetId) || (targetCode && b.bookingCode === targetCode)) ||
            res.data[0];
          if (matched) {
            setDbBooking(matched);
          }
        }
      } catch (err) {
        console.warn('BookingPass API Fetch Note:', err);
      }
    }

    fetchBookingFromApi();
    return () => {
      isMounted = false;
    };
  }, [bookingData]);

  const destinationName =
    parking?.name ||
    dbBooking?.venueName ||
    bookingData?.venueName ||
    'BIT College Campus Hub';

  const slotDisplay =
    dbBooking?.resourceCode ||
    slotId ||
    bookingData?.resourceCode ||
    bookingData?.slot_number ||
    'A-101';

  const vehiclePlate =
    dbBooking?.vehicleNumber ||
    bookingData?.vehicleNumber ||
    bookingData?.vehicle_number ||
    'TN-38-AB-1234';

  const floorLevel =
    dbBooking?.resourceType ||
    bookingData?.resourceType ||
    'PARKING';

  // 2. Format Stored Database Booking Date & Time
  const storedBookingDateTime = useMemo(() => {
    const rawTime =
      dbBooking?.startTime ||
      dbBooking?.start_time ||
      dbBooking?.createdAt ||
      bookingData?.startTime ||
      bookingData?.start_time;

    if (rawTime) {
      const dt = new Date(rawTime);
      if (!isNaN(dt.getTime())) {
        const dateStr = dt.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
        const timeStr = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        return `${dateStr} • ${timeStr}`;
      }
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    return `${dateStr} • ${timeStr}`;
  }, [dbBooking, bookingData]);

  // 3. Cryptographically Signed QR Payload (verified by Staff via HMAC-SHA256)
  const staticQRValue = useMemo(() => {
    return JSON.stringify({
      passId: uniquePassId,
      signature: dbBooking?.qrSignature || bookingData?.qrSignature || '',
      location: destinationName,
      slot: slotDisplay,
      type: floorLevel,
    });
  }, [uniquePassId, dbBooking, bookingData, destinationName, slotDisplay, floorLevel]);

  // 4. Live Refresh Listener
  const [passStatus, setPassStatus] = useState(dbBooking?.status || bookingData?.status || 'CONFIRMED');
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    if (dbBooking?.status) {
      setPassStatus(dbBooking.status);
    }
  }, [dbBooking?.status]);

  useEffect(() => {
    const channel = realtimeService.subscribeToBookings(async () => {
      const res = await bookingService.getMyBookings();
      const targetId = dbBooking?.id || bookingData?.id;
      if (res.success && targetId) {
        const found = res.data.find((b) => b.id === targetId);
        if (found?.status) setPassStatus(found.status);
      }
    });

    return () => {
      realtimeService.unsubscribe(channel);
    };
  }, [dbBooking?.id, bookingData?.id]);

  // ── Handle Cancel Slot Reservation via Spring Boot ───────────────────────────
  const handleCancelSlot = () => {
    if (passStatus === 'CANCELLED') {
      Alert.alert('Already Cancelled', 'This reservation has already been cancelled.');
      return;
    }

    const bookingId = dbBooking?.id || bookingData?.id || bookingData?.booking_id;
    if (!bookingId) {
      Alert.alert('Error', 'Missing booking ID to cancel.');
      return;
    }

    Alert.alert(
      'Cancel Reservation',
      `Are you sure you want to cancel your reservation for ${slotDisplay}?`,
      [
        { text: 'Keep Slot', style: 'cancel' },
        {
          text: 'Cancel Reservation',
          style: 'destructive',
          onPress: async () => {
            setIsCancelling(true);
            try {
              const res = await bookingService.cancelBooking(bookingId);
              if (!res.success) {
                throw new Error(res.error || 'Failed to cancel reservation.');
              }
              setPassStatus('CANCELLED');
              setDbBooking(res.booking);
              Alert.alert('Cancelled', `${slotDisplay} reservation cancelled and refunded.`);
            } catch (err) {
              console.error('Cancel Slot Error:', err);
              Alert.alert('Error', err?.message || 'Failed to cancel reservation.');
            } finally {
              setIsCancelling(false);
            }
          },
        },
      ]
    );
  };

  const handleShareQR = async () => {
    try {
      await Share.share({
        message: `SpaceNow Pass ${uniquePassId} — ${destinationName} (${slotDisplay}) • ${storedBookingDateTime}`,
      });
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Icon name="arrow-left" size={24} color="#1A1D20" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Booking Pass</Text>
        <View style={styles.avatar}>
          <Icon name="user" size={16} color="#FFFFFF" />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Pass Card Container */}
        <View style={styles.passCard}>
          {/* Top section */}
          <View style={styles.cardTop}>
            <View style={styles.locationHeader}>
              <Text style={styles.locationLabel}>PARKING LOCATION</Text>
              <View style={[styles.confirmedBadge, passStatus === 'CHECKED_IN' && { backgroundColor: '#DCFCE7' }]}>
                <Text style={[styles.confirmedText, passStatus === 'CHECKED_IN' && { color: '#15803D' }]}>
                  {passStatus}
                </Text>
              </View>
            </View>
            <Text style={styles.locationName}>{destinationName}</Text>

            <View style={styles.metaRow}>
              <View>
                <Text style={styles.metaLabel}>Booking ID</Text>
                <Text style={styles.metaValue}>{uniquePassId}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.metaLabel}>Booking Date & Time</Text>
                <Text style={styles.metaValue}>{storedBookingDateTime}</Text>
              </View>
            </View>
          </View>

          {/* Ticket Tear line */}
          <View style={styles.tearLineContainer}>
            <View style={styles.leftCircleCutout} />
            <View style={styles.dashedLine} />
            <View style={styles.rightCircleCutout} />
          </View>

          {/* Static Unique QR Code middle section */}
          <View style={styles.cardMiddle}>
            <View style={styles.qrScannerFrame}>
              {/* Corner brackets */}
              <View style={[styles.cornerBracket, styles.topLeftBracket]} />
              <View style={[styles.cornerBracket, styles.topRightBracket]} />
              <View style={[styles.cornerBracket, styles.bottomLeftBracket]} />
              <View style={[styles.cornerBracket, styles.bottomRightBracket]} />

              {/* Real QR Container */}
              <View style={styles.qrWrapper}>
                <QRCode
                  value={staticQRValue}
                  size={120}
                  color="#1A1D20"
                  backgroundColor="#FFFFFF"
                />
              </View>
            </View>
            <Text style={styles.scanNotice}>Scan at the entrance gate scanner</Text>
          </View>

          {/* Ticket Footer details */}
          <View style={styles.cardBottom}>
            <View style={styles.footerCol}>
              <Text style={styles.footerLabel}>SLOT</Text>
              <Text style={styles.footerValue}>{slotDisplay}</Text>
            </View>
            <View style={styles.footerDivider} />
            <View style={styles.footerCol}>
              <Text style={styles.footerLabel}>VEHICLE</Text>
              <Text style={styles.footerValue}>{vehiclePlate}</Text>
            </View>
            <View style={styles.footerDivider} />
            <View style={styles.footerCol}>
              <Text style={styles.footerLabel}>LEVEL</Text>
              <Text style={styles.footerValue}>{floorLevel}</Text>
            </View>
          </View>
        </View>

        {/* Buttons */}
        <View style={styles.buttonContainer}>
          {passStatus !== 'CANCELLED' ? (
            <TouchableOpacity
              style={styles.navigateButton}
              onPress={onNavigateToSlot}
              activeOpacity={0.85}
            >
              <Icon name="navigation" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.navigateButtonText}>Navigate to Slot</Text>
            </TouchableOpacity>
          ) : (
            <View style={[styles.navigateButton, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', borderWidth: 1 }]}>
              <Icon name="x-circle" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
              <Text style={[styles.navigateButtonText, { color: '#64748B' }]}>Slot Reservation Cancelled</Text>
            </View>
          )}

          {/* Cancel Slot Button */}
          {passStatus !== 'CANCELLED' && (
            <TouchableOpacity
              style={{
                backgroundColor: '#FEE2E2',
                borderRadius: 20,
                paddingVertical: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1.5,
                borderColor: '#FCA5A5',
              }}
              onPress={handleCancelSlot}
              disabled={isCancelling}
              activeOpacity={0.85}
            >
              {isCancelling ? (
                <ActivityIndicator size="small" color="#EF4444" style={{ marginRight: 8 }} />
              ) : (
                <Icon name="x-circle" size={18} color="#EF4444" style={{ marginRight: 8 }} />
              )}
              <Text style={{ color: '#EF4444', fontSize: 14, fontWeight: '800' }}>
                {isCancelling ? 'Cancelling Slot...' : 'Cancel Slot Reservation'}
              </Text>
            </TouchableOpacity>
          )}

          <View style={styles.secondaryButtonRow}>
            <TouchableOpacity style={styles.secondaryButton} activeOpacity={0.8} onPress={handleShareQR}>
              <Icon name="download" size={16} color="#4B5563" style={{ marginRight: 6 }} />
              <Text style={styles.secondaryButtonText}>Download QR</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryButton} activeOpacity={0.8} onPress={handleShareQR}>
              <Icon name="share-2" size={16} color="#4B5563" style={{ marginRight: 6 }} />
              <Text style={styles.secondaryButtonText}>Share QR</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default BookingPass;

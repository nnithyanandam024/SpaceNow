import React, { useState, useEffect, useCallback } from 'react';
import {
  SafeAreaView,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Image,
  ActivityIndicator,
} from 'react-native';
import FeatherIcon from 'react-native-vector-icons/Feather';
import { styles } from './BookingsScreenStyles';
import { bookingService } from '../../../services/bookingService';
import { realtimeService } from '../../../services/realtimeService';

const STATUS_LABEL = {
  CONFIRMED:  'Confirmed',
  HELD:       'Held',
  CHECKED_IN: 'Active',
  COMPLETED:  'Finished',
  CANCELLED:  'Cancelled',
};

const BookingsScreen = ({ onViewDetails }) => {
  const [activeTab, setActiveTab] = useState('Upcoming');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const tabs = ['Upcoming', 'Completed', 'Cancelled'];

  // ─── Fetch bookings from Spring Boot /api/bookings/me ─────────────────────
  const loadBookings = useCallback(async () => {
    try {
      const res = await bookingService.getMyBookings();
      if (!res.success) {
        throw new Error(res.error || 'Could not load bookings.');
      }

      const now = new Date();
      const mapped = (res.data || []).map((b) => {
        const startTime = b.startTime ? new Date(b.startTime) : now;
        const endTime = b.endTime ? new Date(b.endTime) : new Date(startTime.getTime() + 2 * 3600000);
        const isPast = endTime < now;

        let tabName = 'Upcoming';
        if (b.status === 'CANCELLED') {
          tabName = 'Cancelled';
        } else if (b.status === 'COMPLETED' || (isPast && b.status !== 'CHECKED_IN')) {
          tabName = 'Completed';
        }

        let statusLabel = STATUS_LABEL[b.status] || b.status;
        if (isPast && b.status !== 'CANCELLED' && b.status !== 'CHECKED_IN') {
          statusLabel = 'Finished';
        }

        return {
          id:           b.id,
          code:         b.bookingCode,
          bookingCode:  b.bookingCode,
          qrSignature:  b.qrSignature,
          resourceId:   b.resourceId,
          resourceCode: b.resourceCode,
          resourceType: b.resourceType,
          venueId:      b.venueId,
          venueName:    b.venueName || 'BIT College Campus Hub',
          name:         b.venueName || 'BIT College Campus Hub',
          slotNum:      b.resourceCode || 'A-101',
          status:       statusLabel,
          rawStatus:    b.status,
          tab:          tabName,
          startTime:    b.startTime,
          endTime:      b.endTime,
          rawStartTime: b.startTime,
          date:         startTime.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          time:         startTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          price:        `₹${Number(b.amount || 40).toFixed(2)}`,
          vehicle:      b.vehicleNumber || 'TN-38-AB-1234',
          vehicleNumber: b.vehicleNumber || 'TN-38-AB-1234',
          model:        b.resourceType || '',
        };
      });

      setBookings(mapped);
    } catch (e) {
      console.log('BookingsScreen load error:', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();

    const channel = realtimeService.subscribeToBookings(() => {
      loadBookings();
    });

    return () => realtimeService.unsubscribe(channel);
  }, [loadBookings]);

  // ─── Render helpers ────────────────────────────────────────────────────────
  const getFilteredBookings = () => bookings.filter((b) => b.tab === activeTab);

  const getPastBookings = () => bookings.filter((b) => b.tab !== 'Upcoming');

  const renderCard = (booking) => {
    let badgeStyle     = styles.badgeConfirmed;
    let badgeTextStyle = styles.badgeTextConfirmed;
    let priceStyle     = styles.price;
    let buttonStyle    = styles.viewDetailsBtn;
    let buttonTextStyle = styles.viewDetailsBtnText;

    if (booking.status === 'Finished') {
      badgeStyle     = styles.badgeFinished;
      badgeTextStyle = styles.badgeTextFinished;
      priceStyle     = styles.priceFinished;
      buttonStyle    = [styles.viewDetailsBtn, styles.viewDetailsBtnFinished];
      buttonTextStyle = [styles.viewDetailsBtnText, styles.viewDetailsBtnTextFinished];
    } else if (booking.status === 'Cancelled') {
      badgeStyle     = styles.badgeCancelled;
      badgeTextStyle = styles.badgeTextCancelled;
      priceStyle     = styles.priceCancelled;
      buttonStyle    = [styles.viewDetailsBtn, styles.viewDetailsBtnFinished];
      buttonTextStyle = [styles.viewDetailsBtnText, styles.viewDetailsBtnTextFinished];
    } else if (booking.status === 'Active') {
      badgeStyle     = styles.badgeConfirmed;
      badgeTextStyle = styles.badgeTextConfirmed;
    }

    return (
      <View key={booking.id} style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {booking.name}
          </Text>
          <View style={[styles.badge, badgeStyle]}>
            <Text style={badgeTextStyle}>{booking.status}</Text>
          </View>
        </View>

        {/* Booking Code Row */}
        <View style={styles.dateTimeRow}>
          <FeatherIcon name="tag" size={12} color="#6B7280" />
          <Text style={[styles.dateTimeText, { marginLeft: 4, fontSize: 11, color: '#9CA3AF' }]}>
            {booking.code}  •  Slot {booking.slotNum}
          </Text>
        </View>

        <View style={styles.dateTimeRow}>
          <FeatherIcon name="clock" size={14} color="#6B7280" />
          <Text style={styles.dateTimeText}>
            {booking.date} | {booking.time}
          </Text>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.cardBottom}>
          <Text style={priceStyle}>{booking.price}</Text>
          <TouchableOpacity
            style={buttonStyle}
            activeOpacity={0.7}
            onPress={() => onViewDetails?.(booking.name, booking.slotNum, booking)}
          >
            <Text style={buttonTextStyle}>View Details</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ─── Loading state ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <FeatherIcon name="file-text" size={24} color="#1A5FB4" style={styles.headerIcon} />
            <Text style={styles.headerTitle}>My Bookings</Text>
          </View>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#1A5FB4" />
          <Text style={{ marginTop: 12, color: '#64748B', fontSize: 14 }}>Loading your bookings...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const filteredBookings = getFilteredBookings();

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <FeatherIcon name="file-text" size={24} color="#1A5FB4" style={styles.headerIcon} />
          <Text style={styles.headerTitle}>My Bookings</Text>
        </View>
        <View style={styles.avatar}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150' }}
            style={styles.avatarImage}
          />
        </View>
      </View>

      {/* Selection Tabs */}
      <View style={styles.tabsContainer}>
        {tabs.map((tab) => {
          const isActive = activeTab === tab;
          const count = bookings.filter((b) => b.tab === tab).length;
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, isActive && styles.tabActive]}
              activeOpacity={0.8}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                {tab}{count > 0 ? ` (${count})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Scrollable Bookings List */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {filteredBookings.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 60 }}>
            <FeatherIcon name="calendar" size={48} color="#CBD5E1" />
            <Text style={{ marginTop: 16, color: '#94A3B8', fontSize: 15, fontWeight: '600' }}>
              No {activeTab} Bookings
            </Text>
            <Text style={{ marginTop: 6, color: '#CBD5E1', fontSize: 13 }}>
              Your {activeTab.toLowerCase()} bookings will appear here
            </Text>
          </View>
        ) : (
          filteredBookings.map((booking) => renderCard(booking))
        )}

        {/* Past Bookings section shown below Upcoming */}
        {activeTab === 'Upcoming' && getPastBookings().length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#4B5563' }}>
                Past Bookings
              </Text>
            </View>
            {getPastBookings().map((booking) => renderCard(booking))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export default BookingsScreen;

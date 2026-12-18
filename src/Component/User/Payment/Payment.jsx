import React, { useState, useRef } from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { styles } from './PaymentStyles';
import { bookingService } from '../../../services/bookingService';

const Payment = ({ parking, slotId, selectedSlot, bookingDetails, onBack, onPaySuccess }) => {
  const destinationName = parking?.name || 'BIT College Campus Hub';
  const rate = parking?.rate || 20;

  const durationHours = bookingDetails?.durationHours || 2;
  const baseRateTotal = rate * durationHours;
  const promoDiscount = Math.round(baseRateTotal * 0.1);
  const serviceFee = 10;
  const totalPrice = bookingDetails?.totalPrice || Math.max(0, baseRateTotal - promoDiscount + serviceFee);

  const slotDisplayId = selectedSlot?.id || bookingDetails?.slotNumber || slotId || 'A-101';
  const resourceId = selectedSlot?.rawId || bookingDetails?.slotId;
  const holdToken = selectedSlot?.holdToken || null;
  const vehiclePlate = bookingDetails?.vehicleNumber || 'TN-38-AB-1234';

  const [selectedMethod, setSelectedMethod] = useState('upi');
  const [isProcessing, setIsProcessing] = useState(false);
  const idempotencyKeyRef = useRef(`idem-${Date.now()}-${Math.floor(Math.random() * 100000)}`);

  const paymentMethods = [
    {
      id: 'upi',
      title: 'UPI',
      subtitle: 'Pay via GPay, PhonePe, Paytm',
      icon: 'smartphone',
    },
    {
      id: 'card',
      title: 'Credit / Debit Card',
      subtitle: 'Visa, Mastercard, RuPay',
      icon: 'credit-card',
    },
    {
      id: 'netbanking',
      title: 'Net Banking',
      subtitle: 'All Major Indian Banks',
      icon: 'home',
    },
    {
      id: 'wallet',
      title: 'ParkNow Wallet',
      subtitle: 'Balance: ₹2,450.00',
      icon: 'pocket',
    },
  ];

  // ── Handle "Pay Now" Click: Confirm Booking via Spring Boot (Redis hold + @Version + Idempotency) ──
  const handlePayNow = async () => {
    if (isProcessing) return;
    if (!resourceId) {
      Alert.alert('Missing Resource', 'Please go back and select a space first.');
      return;
    }
    setIsProcessing(true);

    try {
      const startTime = bookingDetails?.startTime || new Date().toISOString();
      const endTime = bookingDetails?.endTime || new Date(Date.now() + durationHours * 3600000).toISOString();
      const paymentMethodEnum = selectedMethod.toUpperCase() === 'CARD' ? 'CARD' : 'UPI';

      const bookingRes = await bookingService.confirmBooking({
        resourceId,
        startTime,
        endTime,
        holdToken,
        vehicleNumber: vehiclePlate,
        paymentMethod: paymentMethodEnum,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (!bookingRes?.success || !bookingRes?.booking) {
        if (bookingRes?.status === 409) {
          Alert.alert(
            'Slot Unavailable',
            bookingRes?.error || 'This space was just reserved by another driver. Please choose another space.',
            [{ text: 'Choose Another', onPress: onBack }]
          );
          return;
        }
        throw new Error(bookingRes?.error || 'Could not confirm booking.');
      }

      onPaySuccess?.(bookingRes.booking);
    } catch (error) {
      console.error('PayNow Execution Error:', error);
      Alert.alert(
        'Booking Failed',
        error?.message || 'Unable to process payment and reserve space. Please try again.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Icon name="arrow-left" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payment</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Booking Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={styles.summaryTextCol}>
              <Text style={styles.parkingName} numberOfLines={1}>{destinationName}</Text>
              <Text style={styles.slotDetails}>Slot {slotDisplayId} • Vehicle {vehiclePlate}</Text>
            </View>
            <View style={styles.totalCol}>
              <Text style={styles.totalLabel}>TOTAL</Text>
              <Text style={styles.totalValue}>₹{totalPrice.toFixed(2)}</Text>
            </View>
          </View>

          <View style={styles.timeRow}>
            <Icon name="clock" size={14} color="#0052cc" style={{ marginRight: 6 }} />
            <Text style={styles.timeText}>{durationHours} Hours Duration</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.spotRow}>
            <View style={styles.spotLeft}>
              <View style={styles.pBadge}>
                <Text style={styles.pBadgeText}>P</Text>
              </View>
              <Text style={styles.spotLabel}>Reserved Spot</Text>
            </View>
            <View style={styles.confirmedBadge}>
              <Text style={styles.confirmedText}>Ready</Text>
            </View>
          </View>
        </View>

        {/* Payment Methods */}
        <Text style={styles.sectionTitle}>SELECT PAYMENT METHOD</Text>
        <View style={styles.paymentMethodsList}>
          {paymentMethods.map((method) => {
            const isSelected = selectedMethod === method.id;
            return (
              <TouchableOpacity
                key={method.id}
                style={[
                  styles.paymentOption,
                  isSelected && styles.paymentOptionSelected,
                ]}
                onPress={() => setSelectedMethod(method.id)}
                activeOpacity={0.8}
              >
                <View style={styles.optionLeft}>
                  <View style={styles.iconCircle}>
                    <Icon name={method.icon} size={18} color="#0052cc" />
                  </View>
                  <View>
                    <Text style={styles.optionTitle}>{method.title}</Text>
                    <Text style={styles.optionSubtitle}>{method.subtitle}</Text>
                  </View>
                </View>
                <View style={styles.radioOutline}>
                  {isSelected && <View style={styles.radioDot} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Security Notice */}
        <View style={styles.securityContainer}>
          <View style={styles.securityTitleRow}>
            <Icon name="shield" size={16} color="#16A34A" style={{ marginRight: 6 }} />
            <Text style={styles.securityTitle}>Secure 256-bit SSL Encrypted</Text>
          </View>
          <Text style={styles.securitySubtitle}>
            Your transaction is protected by advanced security protocols for global safety standards.
          </Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Footer Bar */}
      <View style={styles.footerBar}>
        <View style={styles.payableCol}>
          <Text style={styles.payableLabel}>Payable Amount</Text>
          <Text style={styles.payableValue}>₹{totalPrice.toFixed(2)}</Text>
        </View>
        <TouchableOpacity style={styles.payButton} onPress={handlePayNow} activeOpacity={0.85} disabled={isProcessing}>
          {isProcessing ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Text style={styles.payButtonText}>Pay Now</Text>
              <Icon name="arrow-right" size={20} color="#FFFFFF" style={{ marginLeft: 6 }} />
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default Payment;

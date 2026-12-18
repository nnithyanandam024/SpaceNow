import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  SafeAreaView,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  Image,
} from 'react-native';
import { WebView } from 'react-native-webview';
import FeatherIcon from 'react-native-vector-icons/Feather';
import MaterialIcon from 'react-native-vector-icons/MaterialIcons';
import { styles } from './NavigationStyles';
import { locationService } from '../../../services/locationService';
import { buildNavigationMapHTML } from '../../../services/leafletMapService';
import { osmMapService } from '../../../services/osmMapService';

const Navigation = ({ parking, slotId, onBack, onArrive }) => {
  const [isMuted, setIsMuted] = useState(false);
  const webViewRef = useRef(null);

  // Fallbacks for display variables
  const destinationName = parking?.name || 'Grand Central Parking';
  const targetSlot = slotId || 'B-12';
  const lat = parking?.lat || 11.5034;
  const lng = parking?.lng || 77.2444;

  const address = parking?.street
    ? `${parking.street}, ${parking.city || 'Sathyamangalam, TN'}`
    : parking?.address || 'Sathyamangalam, Tamil Nadu';

  const duration = parking?.time ? parking.time.replace('s', '') : '8 min';
  const distanceText = parking?.distance
    ? parking.distance.replace(' away', '').replace(' miles', ' mi').replace(' mile', ' mi')
    : '1.2 km';

  const [liveDistance, setLiveDistance] = useState(distanceText);
  const [liveDuration, setLiveDuration] = useState(duration);
  const [nextTurn, setNextTurn] = useState({
    distanceText: 'Calculating...',
    instruction: `Head toward ${destinationName}`,
    iconName: 'navigation',
  });
  const latestRouteRef = useRef(null);

  const getTurnIcon = (modifier = '', type = '') => {
    if (type === 'arrive') return 'flag';
    if (modifier.includes('left')) return 'turn-left';
    if (modifier.includes('right')) return 'turn-right';
    return 'straight';
  };

  useEffect(() => {
    let watchId = null;
    let isCancelled = false;

    async function loadOSRMRoute(originLat, originLng) {
      const routeRes = await osmMapService.getDrivingRoute(
        { latitude: originLat, longitude: originLng },
        { latitude: lat, longitude: lng }
      );
      if (isCancelled) return;

      if (routeRes.success && routeRes.latLngPath?.length >= 2) {
        latestRouteRef.current = routeRes.latLngPath;
        setLiveDistance(`${routeRes.distanceKm} km`);
        setLiveDuration(`${routeRes.durationMin} min`);
        if (routeRes.nextStep) {
          setNextTurn({
            distanceText: routeRes.nextStep.distanceText,
            instruction: routeRes.nextStep.instruction,
            iconName: getTurnIcon(routeRes.nextStep.modifier, routeRes.nextStep.type),
          });
        }
        webViewRef.current?.postMessage(
          JSON.stringify({
            type: 'setRoute',
            coordinates: routeRes.latLngPath,
            fitBounds: true,
          })
        );
      } else {
        const dist = locationService.calculateDistance(originLat, originLng, lat, lng);
        setLiveDistance(`${dist} km`);
        setNextTurn({
          distanceText: `${dist} km away`,
          instruction: `Proceed to ${destinationName}`,
          iconName: 'straight',
        });
      }
    }

    async function initLocation() {
      const hasPerm = await locationService.requestLocationPermission();
      if (hasPerm) {
        const loc = await locationService.getCurrentUserLocation();
        if (loc && !isCancelled) {
          webViewRef.current?.postMessage(
            JSON.stringify({
              type: 'updateUserPosition',
              lat: loc.latitude,
              lng: loc.longitude,
            })
          );
          await loadOSRMRoute(loc.latitude, loc.longitude);
        }

        watchId = locationService.watchUserLocation((updatedLoc) => {
          if (updatedLoc && !isCancelled) {
            const dist = locationService.calculateDistance(updatedLoc.latitude, updatedLoc.longitude, lat, lng);
            setLiveDistance(`${dist} km`);
            webViewRef.current?.postMessage(
              JSON.stringify({
                type: 'updateUserPosition',
                lat: updatedLoc.latitude,
                lng: updatedLoc.longitude,
              })
            );
          }
        });
      } else {
        await loadOSRMRoute(lat - 0.005, lng - 0.005);
      }
    }

    initLocation();

    return () => {
      isCancelled = true;
      if (watchId !== null) locationService.clearWatch(watchId);
    };
  }, [lat, lng, destinationName]);

  const mapHTML = useMemo(
    () => buildNavigationMapHTML(lat, lng),
    [lat, lng]
  );

  const handleRecenter = () => {
    webViewRef.current?.postMessage(JSON.stringify({ type: 'recenter' }));
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <FeatherIcon name="arrow-left" size={24} color="#1A1D20" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{destinationName}</Text>
        <View style={styles.avatar}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100' }}
            style={styles.avatarImage}
          />
        </View>
      </View>

      {/* Interactive Map View */}
      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: mapHTML, baseUrl: 'https://unpkg.com' }}
          style={{ flex: 1 }}
          javaScriptEnabled
          domStorageEnabled
          mixedContentMode="always"
          allowUniversalAccessFromFileURLs
          allowFileAccess
          onLoadEnd={() => {
            if (latestRouteRef.current) {
              webViewRef.current?.postMessage(
                JSON.stringify({
                  type: 'setRoute',
                  coordinates: latestRouteRef.current,
                  fitBounds: true,
                })
              );
            }
          }}
          onError={(e) => console.warn('[NavMap] WebView error:', e.nativeEvent)}
        />

        {/* Floating Action Buttons */}
        <View style={styles.mapFloatingActions}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setIsMuted(!isMuted)}
          >
            <FeatherIcon name={isMuted ? 'volume-x' : 'volume-2'} size={20} color="#1A1D20" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} onPress={handleRecenter}>
            <MaterialIcon name="my-location" size={20} color="#1A1D20" />
          </TouchableOpacity>
        </View>

        {/* Dynamic Route Instruction Bar */}
        <View style={styles.routeBanner}>
          <View style={styles.turnCircle}>
            <MaterialIcon name={nextTurn.iconName} size={26} color="#FFFFFF" />
          </View>
          <View style={styles.routeBannerTextCol}>
            <Text style={styles.distanceText}>{nextTurn.distanceText}</Text>
            <Text style={styles.instructionText} numberOfLines={1}>{nextTurn.instruction}</Text>
          </View>
        </View>
      </View>

      {/* Bottom Control Drawer */}
      <View style={styles.bottomDrawer}>
        <View style={styles.dragHandle} />

        {/* Primary Target Info */}
        <View style={styles.destinationRow}>
          <View style={styles.destLeft}>
            <View style={styles.redPinCircle}>
              <FeatherIcon name="map-pin" size={18} color="#EA4335" />
            </View>
            <View style={styles.destTextCol}>
              <Text style={styles.destName} numberOfLines={1}>{destinationName}</Text>
              <Text style={styles.destAddress} numberOfLines={1}>{address}</Text>
            </View>
          </View>

          {/* Assigned Slot Badge */}
          <View style={styles.slotBadge}>
            <Text style={styles.slotBadgeLabel}>ASSIGNED SLOT</Text>
            <Text style={styles.slotBadgeValue}>{targetSlot}</Text>
          </View>
        </View>

        {/* Navigation Trip Metrics */}
        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <FeatherIcon name="clock" size={16} color="#6B7280" />
            <Text style={styles.metricLabel}>Est. Time</Text>
            <Text style={styles.metricValue}>{liveDuration}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <FeatherIcon name="navigation" size={16} color="#6B7280" />
            <Text style={styles.metricLabel}>Distance</Text>
            <Text style={styles.metricValue}>{liveDistance}</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <FeatherIcon name="shield" size={16} color="#10B981" />
            <Text style={styles.metricLabel}>Security</Text>
            <Text style={[styles.metricValue, { color: '#10B981' }]}>Guarded</Text>
          </View>
        </View>

        {/* Action Button */}
        <TouchableOpacity style={styles.arriveBtn} onPress={onArrive} activeOpacity={0.85}>
          <Text style={styles.arriveBtnText}>ARRIVED AT PARKING</Text>
          <FeatherIcon name="check-circle" size={20} color="#FFFFFF" style={{ marginLeft: 8 }} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default Navigation;

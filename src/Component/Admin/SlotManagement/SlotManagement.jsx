import React, { useState, useEffect, useCallback } from 'react';
import {
  SafeAreaView,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import FeatherIcon from 'react-native-vector-icons/Feather';
import { styles } from './SlotManagementStyles';
import { parkingService } from '../../../services/parkingService';
import { adminService } from '../../../services/adminService';
import { realtimeService } from '../../../services/realtimeService';

const SlotManagement = () => {
  const [slots, setSlots] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  // Modals and Form States
  const [modalVisible, setModalVisible]       = useState(false);
  const [lotModalVisible, setLotModalVisible] = useState(false);
  const [editingSlot, setEditingSlot]         = useState(null);
  
  const [formNumber, setFormNumber] = useState('');
  const [formFloor, setFormFloor]   = useState('Ground Floor');
  const [formLotId, setFormLotId]   = useState('11111111-1111-1111-1111-111111111101');
  const [formType, setFormType]     = useState('PARKING'); // 'PARKING' | 'EV_CHARGER' | 'DESK'
  const [formStatus, setFormStatus] = useState('AVAILABLE');

  // New Location Form State
  const [newLotName, setNewLotName]       = useState('');
  const [newLotAddress, setNewLotAddress] = useState('');
  const [newLotCity, setNewLotCity]       = useState('Sathyamangalam');

  // ── 1. Fetch live venues & multi-asset resources from Spring Boot ─────────
  const loadSlotsFromDB = useCallback(async () => {
    try {
      const locsRes = await parkingService.getParkingLocations();
      const venues = locsRes.success && Array.isArray(locsRes.data) ? locsRes.data : [];
      setLocations(venues.map((v) => ({ ...v, location_id: v.id })));

      const allMapped = [];
      for (const venue of venues) {
        const res = await parkingService.getResourcesForWindow(venue.id);
        if (res.success && Array.isArray(res.data)) {
          res.data.forEach((r) => {
            const typeLabel =
              r.resourceType === 'EV_CHARGER'
                ? 'EV Charging'
                : r.resourceType === 'DESK'
                ? 'Study Desk'
                : 'Parking';

            const statusLabel =
              r.status === 'AVAILABLE'
                ? 'Available'
                : r.status === 'MAINTENANCE'
                ? 'Maintenance'
                : 'Occupied';

            allMapped.push({
              id:        String(r.id),
              rawId:     r.id,
              number:    r.code,
              floor:     r.metadata?.floor || 'Ground Floor',
              lot:       venue.name,
              lotCity:   venue.city || 'Sathyamangalam',
              type:      typeLabel,
              rawType:   r.resourceType,
              status:    statusLabel,
              rawStatus: r.status,
              raw:       { ...r, location_id: venue.id },
            });
          });
        }
      }
      setSlots(allMapped);
    } catch (e) {
      console.log('SlotManagement API fetch error:', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlotsFromDB();

    const channelSlots = realtimeService.subscribeToSlots(1, () => {
      loadSlotsFromDB();
    });

    return () => {
      realtimeService.unsubscribe(channelSlots);
    };
  }, [loadSlotsFromDB]);

  // Handle open modal for new resource
  const handleAddNewSlot = () => {
    setEditingSlot(null);
    setFormNumber('');
    setFormFloor('Ground Floor');
    setFormLotId(locations.length > 0 ? locations[0].location_id : '11111111-1111-1111-1111-111111111101');
    setFormType('PARKING');
    setFormStatus('AVAILABLE');
    setModalVisible(true);
  };

  // Handle open modal for edit (status update)
  const handleEditSlot = (slot) => {
    setEditingSlot(slot);
    setFormNumber(slot.number);
    setFormFloor(slot.floor || 'Ground Floor');
    setFormLotId(slot.raw?.location_id || (locations[0]?.location_id ?? ''));
    setFormType(slot.rawType || 'PARKING');
    setFormStatus(slot.rawStatus || 'AVAILABLE');
    setModalVisible(true);
  };

  // Save Resource (Create or update status via Spring Boot Admin API)
  const handleSaveSlot = async () => {
    if (!formNumber.trim()) {
      Alert.alert('Validation Error', 'Please enter a resource code (e.g. A-105, EV-03, DESK-04).');
      return;
    }

    try {
      if (editingSlot) {
        const res = await adminService.updateResourceStatus(editingSlot.rawId, formStatus);
        if (!res.success) throw new Error(res.error);
        Alert.alert('Success', `Resource ${editingSlot.number} status updated.`);
      } else {
        const res = await adminService.createResource({
          venueId: formLotId,
          code: formNumber.trim().toUpperCase(),
          resourceType: formType,
          metadata: { floor: formFloor || 'Ground Floor' },
        });
        if (!res.success) throw new Error(res.error);
        Alert.alert('Success', `Resource ${formNumber.trim().toUpperCase()} created.`);
      }

      await loadSlotsFromDB();
      setModalVisible(false);
    } catch (e) {
      console.error('Save resource error:', e);
      Alert.alert('Error', e.message || 'Could not save resource configuration.');
    }
  };

  // Create New Venue via Spring Boot Admin API
  const handleSaveNewLot = async () => {
    if (!newLotName.trim()) {
      Alert.alert('Validation Error', 'Please enter a venue name.');
      return;
    }
    try {
      const res = await adminService.createVenue({
        name: newLotName.trim(),
        address: newLotAddress.trim() || 'BIT Campus Zone',
        city: newLotCity.trim() || 'Sathyamangalam',
        latitude: 11.4967,
        longitude: 77.2764,
        baseHourlyRate: 30,
      });

      if (!res.success) throw new Error(res.error);

      await loadSlotsFromDB();
      if (res.data?.id) {
        setFormLotId(res.data.id);
      }
      setNewLotName('');
      setNewLotAddress('');
      setLotModalVisible(false);
      Alert.alert('Success', `New Venue "${newLotName.trim()}" created.`);
    } catch (e) {
      console.error('Save venue error:', e);
      Alert.alert('Error', e.message || 'Could not create new venue.');
    }
  };

  // Delete Resource
  const handleDeleteSlot = (id, rawId) => {
    Alert.alert(
      'Delete Resource',
      'Are you sure you want to delete this resource?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive', 
          onPress: async () => {
            try {
              await adminService.deleteResource(rawId);
              await loadSlotsFromDB();
            } catch (e) {
              console.error('Delete resource error:', e);
            }
          } 
        }
      ]
    );
  };

  // Quick toggle status via Spring Boot Admin API
  const handleToggleStatus = async (slot) => {
    const statusCycle = {
      'Available':   'OCCUPIED',
      'Occupied':    'MAINTENANCE',
      'Maintenance': 'AVAILABLE'
    };
    const nextDbStatus = statusCycle[slot.status] || 'AVAILABLE';
    try {
      await adminService.updateResourceStatus(slot.rawId, nextDbStatus);
      await loadSlotsFromDB();
    } catch (e) {
      console.log('Toggle status error:', e);
    }
  };

  // Filter & Search Logic
  const filteredSlots = slots.filter(s => {
    const matchesSearch = s.number.toLowerCase().includes(search.toLowerCase()) || 
                          s.lot.toLowerCase().includes(search.toLowerCase()) ||
                          s.type.toLowerCase().includes(search.toLowerCase());
    const matchesFilter = filter === 'All' || s.status === filter || s.type === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.statusBarSpacer} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Slot Management</Text>
        <View style={styles.headerButtonsRow}>
          <TouchableOpacity 
            style={[styles.addButton, { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#DBEAFE' }]}
            onPress={() => setLotModalVisible(true)}
            activeOpacity={0.8}
          >
            <FeatherIcon name="folder-plus" size={16} color="#0052cc" />
            <Text style={[styles.addButtonText, { color: '#0052cc' }]}>+ Lot</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.addButton}
            onPress={handleAddNewSlot}
            activeOpacity={0.8}
          >
            <FeatherIcon name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.addButtonText}>+ Slot</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* Lot Overview Banner (Live Table DB Metrics) */}
        <View style={styles.overviewCard}>
          <View style={styles.overviewHeader}>
            <View>
              <Text style={styles.overviewSubtitle}>LIVE TABLE DB INVENTORY</Text>
              <Text style={styles.overviewTitle}>{slots.length} Total Slots</Text>
            </View>
            <FeatherIcon name="layers" size={32} color="#DBEAFE" />
          </View>

          <View style={styles.metricsGrid}>
            <View style={styles.metricCol}>
              <Text style={styles.metricValue}>{slots.filter(s => s.status === 'Available').length}</Text>
              <Text style={styles.metricLabel}>Available</Text>
            </View>
            <View style={styles.metricCol}>
              <Text style={styles.metricValue}>{slots.filter(s => s.status === 'Occupied').length}</Text>
              <Text style={styles.metricLabel}>Occupied</Text>
            </View>
            <View style={styles.metricCol}>
              <Text style={styles.metricValue}>{slots.filter(s => s.status === 'Maintenance').length}</Text>
              <Text style={styles.metricLabel}>Maintenance</Text>
            </View>
          </View>
        </View>

        {/* Filter and Search Section */}
        <View style={styles.filterSection}>
          <View style={styles.searchBar}>
            <FeatherIcon name="search" size={16} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by slot number, lot, or type..."
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <FeatherIcon name="x" size={16} color="#94A3B8" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Filter Chips Scroll */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterChipsScroll}>
            {['All', 'Available', 'Occupied', 'Parking', 'EV Charging', 'Study Desk', 'Maintenance'].map(chip => (
              <TouchableOpacity
                key={chip}
                style={[styles.chip, filter === chip && styles.chipActive]}
                onPress={() => setFilter(chip)}
              >
                <Text style={[styles.chipText, filter === chip && styles.chipTextActive]}>{chip}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Slot Inventory List Cards */}
        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#0052cc" />
            <Text style={{ marginTop: 10, color: '#64748B', fontSize: 13 }}>Loading slots from database...</Text>
          </View>
        ) : filteredSlots.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40 }}>
            <FeatherIcon name="layers" size={32} color="#94A3B8" style={{ marginBottom: 8 }} />
            <Text style={{ fontSize: 14, color: '#64748B', fontWeight: '600' }}>No matching parking slots found.</Text>
          </View>
        ) : (
          filteredSlots.map(item => (
            <View key={item.id} style={styles.slotCard}>
              <View style={styles.slotCardHeader}>
                <Text style={styles.slotNumber}>{item.number}</Text>
                <View style={
                  item.status === 'Available' ? styles.statusBadgeAvailable :
                  item.status === 'Occupied' ? styles.statusBadgeOccupied : styles.statusBadgeMaintenance
                }>
                  <Text style={
                    item.status === 'Available' ? styles.statusTextAvailable :
                    item.status === 'Occupied' ? styles.statusTextOccupied : styles.statusTextMaintenance
                  }>{item.status}</Text>
                </View>
              </View>

              <Text style={styles.lotName}>{item.lot}</Text>

              <View style={styles.metaRow}>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeText}>{item.type}</Text>
                </View>
                <Text style={styles.rateText}>{item.floor}</Text>
              </View>

              {/* Action Buttons */}
              <View style={styles.cardActionsRow}>
                <TouchableOpacity 
                  style={styles.iconActionBtn}
                  onPress={() => handleToggleStatus(item)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="refresh-cw" size={16} color="#0052cc" />
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.iconActionBtn}
                  onPress={() => handleEditSlot(item)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="edit-2" size={16} color="#0052cc" />
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[styles.iconActionBtn, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}
                  onPress={() => handleDeleteSlot(item.id, item.rawId)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="trash-2" size={16} color="#EF4444" />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

      </ScrollView>

      {/* Add / Edit Slot Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{editingSlot ? 'Edit Slot Configuration' : 'Add New Parking Slot'}</Text>
            
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Slot Number / Code</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. A-105"
                placeholderTextColor="#94A3B8"
                value={formNumber}
                onChangeText={setFormNumber}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Parking Location / Facility</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', marginVertical: 4 }}>
                {locations.map((loc) => (
                  <TouchableOpacity
                    key={loc.location_id}
                    style={[
                      styles.optionPill,
                      formLotId === loc.location_id && styles.optionPillActive,
                      { marginRight: 8 }
                    ]}
                    onPress={() => setFormLotId(loc.location_id)}
                  >
                    <Text style={[styles.optionPillText, formLotId === loc.location_id && styles.optionPillTextActive]}>
                      {loc.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Floor Level</Text>
              <View style={styles.optionPillRow}>
                {['Ground Floor', 'Floor 1', 'Floor 2', 'Basement'].map((fl) => (
                  <TouchableOpacity
                    key={fl}
                    style={[styles.optionPill, formFloor === fl && styles.optionPillActive]}
                    onPress={() => setFormFloor(fl)}
                  >
                    <Text style={[styles.optionPillText, formFloor === fl && styles.optionPillTextActive]}>{fl}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Resource Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', marginVertical: 4 }}>
                {[
                  { key: 'PARKING',    label: 'Parking Bay' },
                  { key: 'EV_CHARGER', label: 'EV Charger' },
                  { key: 'DESK',       label: 'Study Desk' },
                ].map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    style={[styles.optionPill, formType === t.key && styles.optionPillActive, { marginRight: 8 }]}
                    onPress={() => setFormType(t.key)}
                  >
                    <Text style={[styles.optionPillText, formType === t.key && styles.optionPillTextActive]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Status (Slot Status Enum)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', marginVertical: 4 }}>
                {[
                  { key: 'AVAILABLE',   label: 'Available' },
                  { key: 'OCCUPIED',    label: 'Occupied' },
                  { key: 'RESERVED',    label: 'Reserved' },
                  { key: 'MAINTENANCE', label: 'Maintenance' },
                ].map((st) => (
                  <TouchableOpacity
                    key={st.key}
                    style={[styles.optionPill, formStatus === st.key && styles.optionPillActive, { marginRight: 8 }]}
                    onPress={() => setFormStatus(st.key)}
                  >
                    <Text style={[styles.optionPillText, formStatus === st.key && styles.optionPillTextActive]}>{st.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveSlot}>
                <Text style={styles.saveBtnText}>Save Configuration</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add New Location Modal (schema: name, address, city) */}
      <Modal visible={lotModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Register New Parking Location</Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Location / Facility Name</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. BIT Plaza Parking"
                placeholderTextColor="#94A3B8"
                value={newLotName}
                onChangeText={setNewLotName}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Street Address</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Sathyamangalam Main Rd"
                placeholderTextColor="#94A3B8"
                value={newLotAddress}
                onChangeText={setNewLotAddress}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>City</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. Sathyamangalam"
                placeholderTextColor="#94A3B8"
                value={newLotCity}
                onChangeText={setNewLotCity}
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setLotModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveNewLot}>
                <Text style={styles.saveBtnText}>Create Location</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

export default SlotManagement;

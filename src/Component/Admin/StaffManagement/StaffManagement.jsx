import React, { useState, useEffect, useCallback } from 'react';
import {
  SafeAreaView,
  Text,
  View,
  TouchableOpacity,
  FlatList,
  TextInput,
  Modal,
  Alert,
  ScrollView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import FeatherIcon from 'react-native-vector-icons/Feather';
import { styles } from './StaffManagementStyles';
import { adminService } from '../../../services/adminService';
import { parkingService } from '../../../services/parkingService';
import { realtimeService } from '../../../services/realtimeService';

const StaffManagement = () => {
  const [staffList, setStaffList] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading]     = useState(true);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  // Modals & Form
  const [modalVisible, setModalVisible] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);

  const [formName, setFormName]             = useState('');
  const [formEmail, setFormEmail]           = useState('');
  const [formRole, setFormRole]             = useState('Gate Attendant');
  const [formShift, setFormShift]           = useState('MORNING');
  const [formPhone, setFormPhone]           = useState('');
  const [formStatus, setFormStatus]         = useState('Active');
  const [formLocationId, setFormLocationId] = useState('11111111-1111-1111-1111-111111111101');

  // ── 1. Load Staff List & Venues from Spring Boot Admin API ───────────────
  const loadStaffFromDB = useCallback(async () => {
    try {
      const locsRes = await parkingService.getParkingLocations();
      if (locsRes.success && locsRes.data) {
        setLocations(locsRes.data.map((v) => ({ ...v, location_id: v.id })));
      }

      const staffRes = await adminService.getStaffList();
      if (staffRes.success && Array.isArray(staffRes.data)) {
        const mapped = staffRes.data.map((u) => ({
          id:          String(u.id),
          rawId:       u.id,
          userId:      u.id,
          name:        u.fullName || 'Staff Member',
          email:       u.email || 'staff@parknow.com',
          role:        'Gate Attendant',
          shift:       'Morning Shift',
          rawShift:    'MORNING',
          phone:       u.phone || '+91 9000000002',
          status:      'Active',
          locationId:  '11111111-1111-1111-1111-111111111101',
          assignedLoc: locsRes.data?.[0]?.name || 'BIT College Campus Hub',
          raw:         u,
        }));
        setStaffList(mapped);
      }
    } catch (e) {
      console.log('StaffManagement API fetch error:', e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaffFromDB();
    const handle = realtimeService.subscribeToBookings(() => loadStaffFromDB());
    return () => realtimeService.unsubscribe(handle);
  }, [loadStaffFromDB]);

  const handleAddNewStaff = () => {
    setEditingStaff(null);
    setFormName('');
    setFormEmail('');
    setFormRole('Gate Attendant');
    setFormShift('MORNING');
    setFormPhone('');
    setFormStatus('Active');
    setFormLocationId(locations.length > 0 ? locations[0].location_id : '');
    setModalVisible(true);
  };

  const handleEditStaff = (staff) => {
    setEditingStaff(staff);
    setFormName(staff.name);
    setFormEmail(staff.email);
    setFormRole(staff.role);
    setFormShift(staff.rawShift || 'MORNING');
    setFormPhone(staff.phone);
    setFormStatus(staff.status);
    setFormLocationId(staff.locationId || '');
    setModalVisible(true);
  };

  // Register Staff via Spring Boot Admin API
  const handleSaveStaff = async () => {
    if (!formName.trim()) {
      Alert.alert('Validation Error', 'Please enter staff member name.');
      return;
    }

    try {
      if (editingStaff) {
        Alert.alert('Info', 'Staff profile editing is managed via Admin API.');
        setModalVisible(false);
        return;
      }

      const generatedEmail = formEmail.trim() || `${formName.toLowerCase().replace(/\s+/g, '')}@parknow.com`;
      const res = await adminService.createStaff({
        fullName: formName.trim(),
        email: generatedEmail,
        phone: formPhone.trim() || '+91 9000000000',
        password: 'staff123',
      });

      if (!res.success) throw new Error(res.error);

      await loadStaffFromDB();
      setModalVisible(false);
      Alert.alert('Success', `Staff account created for ${generatedEmail}.`);
    } catch (e) {
      console.error('Save staff error:', e);
      Alert.alert('Error', e.message || 'Could not save staff member details.');
    }
  };

  const handleDeleteStaff = () => {
    Alert.alert('Info', 'Deactivating staff accounts is restricted in this demo.');
  };

  const handleToggleStatus = () => {
    loadStaffFromDB();
  };

  const filteredStaff = staffList.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase()) ||
                          s.role.toLowerCase().includes(search.toLowerCase()) ||
                          s.assignedLoc.toLowerCase().includes(search.toLowerCase()) ||
                          s.phone.includes(search);
    const matchesFilter = filter === 'All' || s.status === filter;
    return matchesSearch && matchesFilter;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.statusBarSpacer} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Staff Management</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={handleAddNewStaff}
          activeOpacity={0.8}
        >
          <FeatherIcon name="user-plus" size={16} color="#FFFFFF" />
          <Text style={styles.addButtonText}>Add Staff</Text>
        </TouchableOpacity>
      </View>

      {/* Search & Filters */}
      <View style={styles.filterSection}>
        <View style={styles.searchBar}>
          <FeatherIcon name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, role, facility, or phone..."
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

        <View style={styles.filterChips}>
          {['All', 'Active', 'On Break', 'Offline'].map(chip => (
            <TouchableOpacity
              key={chip}
              style={[styles.chip, filter === chip && styles.chipActive]}
              onPress={() => setFilter(chip)}
            >
              <Text style={[styles.chipText, filter === chip && styles.chipTextActive]}>{chip}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Staff List */}
      {loading ? (
        <View style={{ paddingVertical: 40, alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#0052cc" />
          <Text style={{ marginTop: 10, color: '#64748B', fontSize: 13 }}>Loading staff profiles from DB...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredStaff}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <FeatherIcon name="users" size={32} color="#94A3B8" />
              <Text style={styles.emptyText}>No matching staff members found.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.staffCard}>
              <View style={styles.cardInfo}>
                <View style={styles.titleRow}>
                  <Text style={styles.staffName}>{item.name}</Text>
                  <View style={[
                    styles.statusIndicator,
                    {
                      backgroundColor: item.status === 'Active' ? '#DCFCE7' : item.status === 'On Break' ? '#FEF3C7' : '#F1F5F9',
                      borderColor: item.status === 'Active' ? '#A7F3D0' : item.status === 'On Break' ? '#FDE68A' : '#E2E8F0',
                      borderWidth: 1,
                    }
                  ]}>
                    <Text style={[
                      styles.statusText,
                      { color: item.status === 'Active' ? '#16A34A' : item.status === 'On Break' ? '#D97706' : '#64748B' }
                    ]}>{item.status}</Text>
                  </View>
                </View>

                <Text style={styles.roleText}>{item.role} • {item.shift}</Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <FeatherIcon name="map-pin" size={12} color="#0052cc" style={{ marginRight: 4 }} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#0052cc' }}>{item.assignedLoc}</Text>
                </View>

                <View style={styles.metaRow}>
                  <FeatherIcon name="phone" size={12} color="#64748B" />
                  <Text style={styles.metaText}>{item.phone}</Text>
                </View>
              </View>

              {/* Horizontal Action Buttons Row */}
              <View style={styles.actionsRow}>
                <TouchableOpacity 
                  style={styles.actionIconBtn} 
                  onPress={() => handleToggleStatus(item)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="refresh-cw" size={16} color="#0052cc" />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.actionIconBtn} 
                  onPress={() => handleEditStaff(item)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="edit-2" size={16} color="#0052cc" />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.actionIconBtn, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]} 
                  onPress={() => handleDeleteStaff(item.id, item.rawId)}
                  activeOpacity={0.8}
                >
                  <FeatherIcon name="trash-2" size={16} color="#EF4444" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Add / Edit Staff Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>{editingStaff ? 'Edit Staff Member' : 'Register Staff Member'}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <FeatherIcon name="x" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Full Name</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. John Doe"
                  placeholderTextColor="#94A3B8"
                  value={formName}
                  onChangeText={setFormName}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Assigned Parking Facility (staff_assignments)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', marginVertical: 4 }}>
                  {locations.map((loc) => (
                    <TouchableOpacity
                      key={loc.location_id}
                      style={[
                        styles.optionPill,
                        formLocationId === loc.location_id && styles.optionPillActive,
                        { marginRight: 8 }
                      ]}
                      onPress={() => setFormLocationId(loc.location_id)}
                    >
                      <Text style={[styles.optionPillText, formLocationId === loc.location_id && styles.optionPillTextActive]}>
                        {loc.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Job Title / Role</Text>
                <View style={styles.optionPillRow}>
                  {['Gate Attendant', 'Lot Manager', 'Security Guard'].map(r => (
                    <TouchableOpacity
                      key={r}
                      style={[styles.optionPill, formRole === r && styles.optionPillActive]}
                      onPress={() => setFormRole(r)}
                    >
                      <Text style={[styles.optionPillText, formRole === r && styles.optionPillTextActive]}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Shift (shift_enum)</Text>
                <View style={styles.optionPillRow}>
                  {[
                    { key: 'MORNING',   label: 'Morning' },
                    { key: 'EVENING',   label: 'Evening' },
                    { key: 'NIGHT',     label: 'Night' },
                  ].map(sh => (
                    <TouchableOpacity
                      key={sh.key}
                      style={[styles.optionPill, formShift === sh.key && styles.optionPillActive]}
                      onPress={() => setFormShift(sh.key)}
                    >
                      <Text style={[styles.optionPillText, formShift === sh.key && styles.optionPillTextActive]}>{sh.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Contact Phone</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. +1 555-0100"
                  placeholderTextColor="#94A3B8"
                  value={formPhone}
                  onChangeText={setFormPhone}
                  keyboardType="phone-pad"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Employment Status (staff_status_enum)</Text>
                <View style={styles.optionPillRow}>
                  {['Active', 'On Break', 'Offline'].map(st => (
                    <TouchableOpacity
                      key={st}
                      style={[styles.optionPill, formStatus === st && styles.optionPillActive]}
                      onPress={() => setFormStatus(st)}
                    >
                      <Text style={[styles.optionPillText, formStatus === st && styles.optionPillTextActive]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveStaff}>
                <Text style={styles.saveBtnText}>Save Details</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

export default StaffManagement;

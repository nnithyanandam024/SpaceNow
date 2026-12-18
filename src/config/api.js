import { Platform } from 'react-native';

// Android emulator reaches host machine via 10.0.2.2; iOS simulator / local uses localhost
export const API_BASE_URL =
  Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080';

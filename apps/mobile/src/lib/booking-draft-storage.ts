import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createDraftPersist, type DraftBackend } from './booking-draft-persist';

/** Native: SecureStore (đã dùng cho app_mode); web: không ghi đĩa (nháp chỉ trong bộ nhớ). */
const backend: DraftBackend = {
  get: async (k) => (Platform.OS === 'web' ? null : SecureStore.getItemAsync(k)),
  set: async (k, v) => {
    if (Platform.OS !== 'web') await SecureStore.setItemAsync(k, v);
  },
  remove: async (k) => {
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(k);
  },
};

export const persistedBookingDraft = createDraftPersist(backend);

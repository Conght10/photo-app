import { zaloLink } from '@shotbook/shared';
import * as Clipboard from 'expo-clipboard';
import { Linking } from 'react-native';

/**
 * Zalo không có link mở sẵn nội dung tin nhắn → sao chép tin rồi mở cuộc trò chuyện để thợ dán.
 * Không log nội dung (có SĐT/tên khách — CLAUDE.md §3).
 */
export async function copyAndOpenZalo(phoneE164: string, message: string): Promise<void> {
  await Clipboard.setStringAsync(message);
  const link = zaloLink(phoneE164);
  if (link) await Linking.openURL(link);
}

export function callPhone(phoneE164: string): void {
  void Linking.openURL(`tel:${phoneE164}`);
}

export function openDirections(place: string): void {
  void Linking.openURL(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`,
  );
}

export function openZalo(phoneE164: string): void {
  const link = zaloLink(phoneE164);
  if (link) void Linking.openURL(link);
}

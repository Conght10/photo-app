import { fitLongEdge } from '@shotbook/shared';
import * as Crypto from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { PreparedPhoto } from '@/data/portfolio-types';

/** JPEG đủ đẹp cho ảnh mẫu mà vẫn nhỏ hơn nhiều so với 10 MB (BR-35). HEIC → JPEG cũng nhờ bước mã hoá lại này. */
const JPEG_QUALITY = 0.85;

export type PickedAsset = { uri: string; width: number; height: number };

/** Mở thư viện ảnh (không cần quyền riêng: Android Photo Picker / PHPicker). Huỷ → mảng rỗng. */
export async function pickPhotos(opts: {
  multiple: boolean;
  limit: number;
}): Promise<PickedAsset[]> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: opts.multiple,
    selectionLimit: opts.multiple ? Math.max(1, opts.limit) : 1,
    quality: 1,
  });
  if (res.canceled) return [];
  return res.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

const toHex = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * UC-T03 bước 2 ở máy: xoay đúng hướng + thu nhỏ cạnh dài ≤ 2560 (không phóng to) + mã hoá JPEG, rồi sha256 của
 * ĐÚNG byte sẽ tải (server so với hash này). Cơ chế mã hoá lại của hệ điều hành bỏ metadata gốc; server vẫn xoá EXIF/GPS lần nữa.
 */
export async function preparePhoto(asset: PickedAsset): Promise<PreparedPhoto> {
  const target = fitLongEdge(asset.width, asset.height);
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (target.width < asset.width) ctx.resize({ width: target.width });
  const ref = await ctx.renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY });
  const data = await (await fetch(out.uri)).arrayBuffer();
  const sha256 = toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data));
  return {
    uri: out.uri,
    mime: 'image/jpeg',
    width: out.width,
    height: out.height,
    byteLength: data.byteLength,
    sha256,
    data,
  };
}

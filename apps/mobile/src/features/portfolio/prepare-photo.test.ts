import { preparePhoto } from './prepare-photo';

const mockResize = jest.fn();
const mockSaveAsync = jest.fn();
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => ({
      resize: mockResize,
      renderAsync: async () => ({ saveAsync: mockSaveAsync }),
    }),
  },
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  // sha256("") = e3b0c442... → ở đây chỉ cần trả byte cố định để kiểm đổi hex
  digest: jest.fn(async () => Uint8Array.from([0, 15, 255, ...Array(29).fill(1)]).buffer),
}));

describe('preparePhoto (UC-T03 bước 2)', () => {
  beforeEach(() => {
    mockResize.mockClear();
    mockSaveAsync.mockResolvedValue({ uri: 'file:///out.jpg', width: 2560, height: 1707 });
    global.fetch = jest.fn(async () => ({
      arrayBuffer: async () => new ArrayBuffer(1234),
    })) as unknown as typeof fetch;
  });

  it('downsizes a 6000 px photo to long edge 2560 and hashes the final bytes', async () => {
    const p = await preparePhoto({ uri: 'file:///in.heic', width: 6000, height: 4000 });
    expect(mockResize).toHaveBeenCalledWith({ width: 2560 });
    expect(p).toMatchObject({ mime: 'image/jpeg', width: 2560, height: 1707, byteLength: 1234 });
    expect(p.sha256).toMatch(/^000fff(01){29}$/);
    expect(p.sha256).toHaveLength(64);
  });

  it('does not resize (no upscaling) when already small enough', async () => {
    await preparePhoto({ uri: 'file:///in.jpg', width: 2000, height: 1500 });
    expect(mockResize).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from 'vitest';
import { fitLongEdge } from './media-resize';

describe('fitLongEdge (UC-T03 bước 2, BR-35)', () => {
  it('keeps small images unchanged (no upscaling)', () => {
    expect(fitLongEdge(1600, 1200)).toEqual({ width: 1600, height: 1200 });
  });
  it('scales landscape and portrait to long edge 2560', () => {
    expect(fitLongEdge(6000, 4000)).toEqual({ width: 2560, height: 1707 });
    expect(fitLongEdge(3000, 6000)).toEqual({ width: 1280, height: 2560 });
  });
  it('rejects invalid sizes', () => {
    expect(() => fitLongEdge(0, 100)).toThrow('INVALID_SIZE');
  });
});

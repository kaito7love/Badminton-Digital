import { describe, expect, test } from 'vitest';
import { INITIAL_STATUS, gateView, showCompetitionMenu, statusAfterFailure, statusAfterSuccess, statusRetrying } from './featureStatus';

describe('trạng thái tính năng thi đấu', () => {
  test('lần hỏi đầu lỗi mạng → không kết nối được, không phải "chưa bật"; menu vẫn hiện', () => {
    const s = statusAfterFailure(INITIAL_STATUS);
    expect(gateView(s)).toBe('unreachable');
    expect(showCompetitionMenu(s)).toBe(true);
  });

  test('server nói tắt → "chưa bật", menu ẩn', () => {
    const s = statusAfterSuccess(INITIAL_STATUS, { enabled: false, available: false, paymentsEnabled: true });
    expect(gateView(s)).toBe('disabled');
    expect(showCompetitionMenu(s)).toBe(false);
  });

  test('đã bật rồi rớt mạng một lần → vẫn bật', () => {
    const on = statusAfterSuccess(INITIAL_STATUS, { enabled: true, available: true, paymentsEnabled: true });
    const s = statusAfterFailure(on);
    expect(gateView(s)).toBe('ready');
    expect(showCompetitionMenu(s)).toBe(true);
  });

  test('thử lại: đang không kết nối → hiện vòng chờ; thành công → hết lỗi', () => {
    const down = statusAfterFailure(INITIAL_STATUS);
    expect(gateView(statusRetrying(down))).toBe('loading');
    const up = statusAfterSuccess(statusRetrying(down), { enabled: true, available: true, paymentsEnabled: true });
    expect(up.unreachable).toBe(false);
    expect(gateView(up)).toBe('ready');
  });

  test('thử lại khi không có lỗi thì không đổi gì', () => {
    const on = statusAfterSuccess(INITIAL_STATUS, { enabled: true, available: true, paymentsEnabled: true });
    expect(statusRetrying(on)).toBe(on);
  });
});

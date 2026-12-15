import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { heroFacts, pricingRows, faq, FACILITIES, SERVICES } from './HomePage';

const here = dirname(fileURLToPath(import.meta.url));
const source = ['HomePage.jsx', 'BookingCta.jsx'].map((f) => readFileSync(join(here, f), 'utf8')).join('\n');

// Kế hoạch 79 (báo cáo 78 P0-1, P0-2): trang chủ không được hứa điều hệ thống không làm, không được nói tiếng Anh.
describe('trang chủ không còn câu sai sự thật / tiếng Anh', () => {
  test.each([
    'COURTS OPEN', 'RIGHT NOW', 'coaching', 'COACHING', 'BWF', 'Lux', 'LUX', 'sub-second', 'protects your payment',
    'BOOK NOW', 'RESERVE', 'EXPLORE ARENAS', 'FAST BOOKING', 'LIVE INSTANT', 'LIVE OPEN', 'VIP SUITE', 'Smash Analytics',
    'FREQUENTLY ASKED', 'A clean, comfortable environment', '★',
  ])('không có "%s"', (phrase) => {
    expect(source).not.toContain(phrase);
  });
});

describe('heroFacts', () => {
  const hours = { open: '05:00', close: '23:00' };
  test('đếm đúng số sân đang nhận đặt, không tính sân bảo trì', () => {
    expect(heroFacts([{ bookable: true }, { bookable: true }, { bookable: false }], hours))
      .toBe('2 sân nhận đặt · mở cửa 05:00–23:00 hằng ngày');
  });
  test('chưa có sân thì không hiện gì (không có số giả)', () => {
    expect(heroFacts([], hours)).toBeNull();
    expect(heroFacts(undefined, hours)).toBeNull();
  });
});

describe('pricingRows', () => {
  const peak = { peakStartHour: 17, peakEndHour: 22 };
  test('không có sân VIP thì chỉ 2 ô, không treo ô "—"', () => {
    const rows = pricingRows([{ name: 'Sân 1', offpeakPricePerHour: 60000, peakPricePerHour: 90000 }], peak);
    expect(rows).toHaveLength(2);
    expect(rows[0][1]).toBe('60.000đ');
    expect(rows[1][2]).toBe('17:00–22:00 hằng ngày');
  });
  test('có sân VIP thì thêm ô thứ 3 với giá thật', () => {
    const rows = pricingRows([
      { name: 'Sân 1', offpeakPricePerHour: 60000, peakPricePerHour: 90000 },
      { name: 'Sân VIP', offpeakPricePerHour: 100000, peakPricePerHour: 150000 },
    ], peak);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toEqual(['Sân VIP', '150.000đ', 'Giờ cao điểm · giờ thường 100.000đ']);
  });
});

describe('nội dung', () => {
  test('mỗi thẻ tiện ích một câu riêng', () => {
    const texts = FACILITIES.map(([, t]) => t);
    expect(new Set(texts).size).toBe(texts.length);
    expect(new Set(SERVICES.map(([, t]) => t)).size).toBe(SERVICES.length);
  });
  test('hỏi đáp nói đúng giới hạn đặt sân của backend (14 ngày, 3 giờ) và giờ mở cửa', () => {
    const text = faq({ open: '06:00', close: '22:00' }).map((q) => q.join(' ')).join(' ');
    expect(text).toContain('13 ngày sau');
    expect(text).toContain('tối đa 3 giờ');
    expect(text).toContain('06:00–22:00');
  });
});

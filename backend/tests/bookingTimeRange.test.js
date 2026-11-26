const BookingService = require('../src/services/BookingService');

/**
 * E6 (kế hoạch 71): `checkAvailability` — nơi duy nhất trả lời "khung này đặt được không" cho
 * `/public/availability`, `/bookings/availability`, `POST` và `PUT /bookings` — từng không kiểm giờ kết thúc
 * sau giờ bắt đầu, nên khung qua nửa đêm / khung ngược được báo "còn trống". Một lịch nằm trong MỘT ngày.
 */
describe('isValidTimeRange — khung giờ trong một ngày', () => {
  const ok = (startTime, endTime) => BookingService.isValidTimeRange({ startTime, endTime });

  test('khung thường, kể cả sát giờ mở/đóng và dạng HH:mm:ss của cột TIME', () => {
    expect(ok('05:00', '06:00')).toBe(true);
    expect(ok('22:00', '23:00')).toBe(true);
    expect(ok('22:00:00', '23:00:00')).toBe(true);
    expect(ok('9:00', '10:30')).toBe(true);
    expect(ok('00:00', '23:59')).toBe(true);
  });

  test.each([
    ['23:00', '01:00', 'qua nửa đêm'],
    ['22:00', '00:00', 'kết thúc lúc 0h'],
    ['23:59', '00:59', 'qua nửa đêm, lệch phút'],
    ['22:00', '21:00', 'ngược'],
    ['22:00', '22:00', 'bằng nhau'],
    ['22:00:00', '22:00:30', '0 phút (chỉ lệch giây)']
  ])('%s → %s (%s) → không hợp lệ', (startTime, endTime) => {
    expect(ok(startTime, endTime)).toBe(false);
  });

  test.each([
    ['22:00', '24:00'], ['24:00', '25:00'], ['25:00', '26:00'], ['abc', 'xyz'], ['', '10:00'], [null, '10:00'],
    [undefined, undefined], ['10:60', '11:00'], ['10:00', '11:00:60'], ['10:00 ', '11:00'], ['-1:00', '01:00'], ['10', '11']
  ])('dạng giờ sai %p → %p → không hợp lệ', (startTime, endTime) => {
    expect(ok(startTime, endTime)).toBe(false);
  });
});

describe('checkAvailability từ chối khung sai TRƯỚC khi đụng DB', () => {
  test.each([['23:00', '01:00'], ['22:00', '21:00'], ['25:00', '26:00'], ['abc', 'xyz']])(
    '%s → %s → available false, lý do INVALID_TIME_RANGE, câu tiếng Việt',
    async (startTime, endTime) => {
      // courtId không tồn tại và không có DB trong `npm test`: nếu hàm đi tới truy vấn sân thì test này nổ.
      const result = await BookingService.checkAvailability({ courtId: 999999, bookingDate: '2026-12-01', startTime, endTime });
      expect(result).toEqual({
        available: false,
        reason: 'INVALID_TIME_RANGE',
        message: BookingService.UNAVAILABLE.INVALID_TIME_RANGE,
        conflictBookingId: null
      });
    }
  );
});

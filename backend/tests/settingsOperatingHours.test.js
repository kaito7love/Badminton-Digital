// Kế hoạch 62 — kiểm CHÉO trường của operating_hours (giờ đóng sau giờ mở, cao điểm nằm trong giờ mở cửa).
const { operatingHoursViolation } = require('../src/validations/settingValidation');

describe('operatingHoursViolation', () => {
  test.each([
    ['khung chuẩn', { open: '05:00', close: '23:00', peak_start: '17:00', peak_end: '21:00' }],
    ['chỉ giờ mở/đóng', { open: '06:00', close: '22:00' }],
    ['cao điểm sát biên', { open: '05:00', close: '23:00', peak_start: '05:00', peak_end: '23:00' }],
    ['dạng mảng cũ', [{ day: 'x', open: '09:00', close: '08:00' }]],
    ['object rỗng', {}]
  ])('hợp lệ: %s', (_, v) => expect(operatingHoursViolation(v)).toBeNull());

  test.each([
    ['đóng trước mở', { open: '23:00', close: '05:00' }, 'sau giờ mở'],
    ['đóng đúng lúc mở', { open: '08:00', close: '08:00' }, 'sau giờ mở'],
    ['cao điểm ngược', { peak_start: '21:00', peak_end: '17:00' }, 'sau giờ bắt đầu'],
    ['cao điểm bắt đầu trước giờ mở', { open: '06:00', close: '22:00', peak_start: '05:00', peak_end: '10:00' }, 'trong giờ mở cửa'],
    ['cao điểm kết thúc sau giờ đóng', { open: '06:00', close: '22:00', peak_start: '17:00', peak_end: '23:00' }, 'trong giờ mở cửa']
  ])('lỗi: %s', (_, v, part) => expect(operatingHoursViolation(v)).toContain(part));
});

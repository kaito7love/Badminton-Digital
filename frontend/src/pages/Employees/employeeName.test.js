import { describe, it, expect } from 'vitest';
import { employeeName } from './employeeName';

describe('employeeName (kế hoạch 67)', () => {
  it('đọc tên ở user.fullName như API /employees trả về', () => {
    expect(employeeName({ id: 3, position: 'Kỹ thuật', user: { fullName: 'Nhân Viên Test' } })).toBe('Nhân Viên Test');
  });
  it('vẫn nhận bản ghi đã làm phẳng', () => {
    expect(employeeName({ fullName: 'A' })).toBe('A');
    expect(employeeName({ name: 'B' })).toBe('B');
  });
  it('không bao giờ ra "undefined"', () => {
    expect(employeeName({ id: 1 })).toBe('N/A');
    expect(employeeName(null)).toBe('N/A');
  });
});

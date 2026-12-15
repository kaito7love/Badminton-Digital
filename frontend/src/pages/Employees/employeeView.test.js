import { describe, expect, test } from 'vitest';
import { employeeViewFrom, employeeViewParams } from './employeeView';

describe('employeeView — tab Đang làm / Đã nghỉ', () => {
  test('mặc định và giá trị lạ đều là "Đang làm"', () => {
    expect(employeeViewFrom(new URLSearchParams(''))).toBe('active');
    expect(employeeViewFrom(new URLSearchParams('xem=abc'))).toBe('active');
    expect(employeeViewFrom(null)).toBe('active');
  });

  test('?xem=da-nghi mở tab Đã nghỉ', () => {
    expect(employeeViewFrom(new URLSearchParams('xem=da-nghi'))).toBe('retired');
  });

  test('chuyển tab giữ các tham số khác', () => {
    const toRetired = employeeViewParams(new URLSearchParams('a=1'), 'retired');
    expect(toRetired.toString()).toBe('a=1&xem=da-nghi');
    expect(employeeViewParams(toRetired, 'active').toString()).toBe('a=1');
  });
});

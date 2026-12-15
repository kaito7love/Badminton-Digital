import React from 'react';

/**
 * Bộ icon SVG của app (kế hoạch 80). Thay emoji làm icon: emoji vẽ khác nhau theo hệ điều hành, không đổi màu theo chữ,
 * và bị trình đọc màn hình đọc thành tên ("cái cúp", "hai người"). Icon ở đây:
 *  - nét 2px trên khung 24×24, `currentColor` → màu theo lớp `text-*` của nơi dùng;
 *  - `aria-hidden` mặc định: nút chứa icon phải có chữ hoặc `aria-label` riêng;
 *  - tự vẽ trong repo, không thêm thư viện (quyết định của chủ dự án, kế hoạch 80 câu 2).
 */
const Svg = ({ className = 'h-5 w-5', children, strokeWidth = 2, ...rest }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    {...rest}
  >
    {children}
  </svg>
);

const make = (name, paths) => {
  const Icon = (props) => <Svg {...props}>{paths}</Svg>;
  Icon.displayName = name;
  return Icon;
};

// Điều hướng quản trị
export const DashboardIcon = make('DashboardIcon', <>
  <rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" />
  <rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" />
</>);
export const BellIcon = make('BellIcon', <>
  <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 20a2 2 0 0 0 3.4 0" />
</>);
// Sân cầu lông nhìn từ trên: khung, lưới giữa, vạch giao cầu.
export const CourtIcon = make('CourtIcon', <>
  <rect x="3" y="4" width="18" height="16" rx="1.5" /><path d="M12 4v16" /><path d="M3 9h18M3 15h18" />
</>);
export const MapIcon = make('MapIcon', <>
  <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" />
</>);
export const CalendarIcon = make('CalendarIcon', <>
  <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /><path d="M8 14h3v3H8z" />
</>);
export const BoxIcon = make('BoxIcon', <>
  <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="m3 8 9 5 9-5M12 13v8" />
</>);
export const BagIcon = make('BagIcon', <>
  <path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" />
</>);
export const UsersIcon = make('UsersIcon', <>
  <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />
</>);
export const TrophyIcon = make('TrophyIcon', <>
  <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4" /><path d="M12 13v4M8 21h8M9 17h6v4H9z" />
</>);
// Nhánh đấu loại trực tiếp.
export const BracketIcon = make('BracketIcon', <>
  <path d="M3 5h5v5H3M3 14h5v5H3" /><path d="M8 7.5h3v9H8M11 12h4" /><rect x="15" y="9.5" width="6" height="5" rx="1" />
</>);
export const ShuttlecockIcon = make('ShuttlecockIcon', <>
  <circle cx="12" cy="19" r="2.5" /><path d="M10 17 6 4M14 17l4-13M12 16.5V3" /><path d="M7 8h10M8.3 12h7.4" />
</>);
// Vợt cầu lông — "người chơi".
export const RacketIcon = make('RacketIcon', <>
  <ellipse cx="14" cy="9" rx="5.5" ry="6.5" transform="rotate(45 14 9)" /><path d="M10.2 12.8 4 19M5.5 17.5l1 1" />
  <path d="M11.5 6.5l5 5M14 4.5l4.5 4.5" strokeWidth="1.2" />
</>);
export const BanknoteIcon = make('BanknoteIcon', <>
  <rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 10v4M18 10v4" />
</>);
export const CheckCircleIcon = make('CheckCircleIcon', <>
  <circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.5 2.5L16 9.5" />
</>);
export const BadgeIcon = make('BadgeIcon', <>
  <rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="10" r="3" /><path d="M8 17a4 4 0 0 1 8 0" />
</>);
export const ChartIcon = make('ChartIcon', <>
  <path d="M3 3v18h18" /><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5" />
</>);
export const HistoryIcon = make('HistoryIcon', <>
  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" />
</>);
export const ListIcon = make('ListIcon', <>
  <path d="M9 6h12M9 12h12M9 18h12" /><path d="M4 6h.01M4 12h.01M4 18h.01" strokeWidth="3" />
</>);
export const ShieldIcon = make('ShieldIcon', <>
  <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" />
</>);
export const CogIcon = make('CogIcon', <>
  <circle cx="12" cy="12" r="3" />
  <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
</>);

// Khung, thao tác chung
export const SunIcon = make('SunIcon', <>
  <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
</>);
export const MoonIcon = make('MoonIcon', <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />);
export const ChevronLeftIcon = make('ChevronLeftIcon', <path d="m15 18-6-6 6-6" />);
export const ChevronRightIcon = make('ChevronRightIcon', <path d="m9 18 6-6-6-6" />);
export const ChevronDownIcon = make('ChevronDownIcon', <path d="m6 9 6 6 6-6" />);
export const MenuIcon = make('MenuIcon', <path d="M4 6h16M4 12h16M4 18h16" />);
export const CloseIcon = make('CloseIcon', <path d="M18 6 6 18M6 6l12 12" />);
export const LogoutIcon = make('LogoutIcon', <>
  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" />
</>);
export const ExternalIcon = make('ExternalIcon', <>
  <path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
</>);
export const PlusIcon = make('PlusIcon', <path d="M12 5v14M5 12h14" />);
export const PencilIcon = make('PencilIcon', <>
  <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m14 6 4 4" />
</>);
export const TrashIcon = make('TrashIcon', <>
  <path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
</>);
export const SearchIcon = make('SearchIcon', <>
  <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
</>);
export const PrinterIcon = make('PrinterIcon', <>
  <path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" />
</>);
export const PlayIcon = make('PlayIcon', <path d="M7 4v16l13-8L7 4Z" />);
export const StopIcon = make('StopIcon', <rect x="6" y="6" width="12" height="12" rx="1.5" />);
export const AlertIcon = make('AlertIcon', <>
  <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" />
</>);
export const RefreshIcon = make('RefreshIcon', <>
  <path d="M21 12a9 9 0 0 1-15.4 6.4L3 16" /><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8" /><path d="M21 3v5h-5M3 21v-5h5" />
</>);
export const MoreIcon = make('MoreIcon', <>
  <circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" />
</>);
export const CartIcon = make('CartIcon', <>
  <circle cx="9" cy="20" r="1.3" /><circle cx="18" cy="20" r="1.3" /><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6" />
</>);
export const PinIcon = make('PinIcon', <>
  <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" />
</>);
export const ClockIcon = make('ClockIcon', <>
  <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
</>);
export const UserIcon = make('UserIcon', <>
  <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
</>);
export const HomeIcon = make('HomeIcon', <>
  <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" />
</>);
export const StoreIcon = make('StoreIcon', <>
  <path d="M3 9 4.5 4h15L21 9" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M5 12v8h14v-8M10 20v-5h4v5" />
</>);
export const MinusIcon = make('MinusIcon', <path d="M5 12h14" />);
export const CheckIcon = make('CheckIcon', <path d="m5 12.5 4.5 4.5L19 7.5" />);
export const InfoIcon = make('InfoIcon', <>
  <circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" />
</>);

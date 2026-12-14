// Menu khu quản trị (kế hoạch 80 đợt 1): dữ liệu và quy tắc thuần, có test — SidebarLayout chỉ vẽ.
// `roles` bỏ trống = mọi nhân sự đều thấy. Mục chỉ admin mới gọi được API thì chỉ hiện với admin — bày ra một đường dẫn
// chắc chắn trả 403 là mời người ta bấm vào chỗ hỏng. Mỗi mục một icon riêng (trước đây 🏆, 👥, 🎟️ dùng hai lần, 📋 bốn lần).
import {
  BadgeIcon, BagIcon, BanknoteIcon, BellIcon, BoxIcon, BracketIcon, CalendarIcon, ChartIcon, CheckCircleIcon, CogIcon,
  CourtIcon, DashboardIcon, HistoryIcon, ListIcon, MapIcon, RacketIcon, ShieldIcon, ShuttlecockIcon, TrophyIcon, UsersIcon,
} from '../components/icons';

const MANAGERS = ['admin', 'branch_manager'];

export const NAV_GROUPS = [
  {
    key: 'tong-quan',
    label: 'Tổng quan',
    items: [
      { path: '/dashboard', label: 'Tổng quan', icon: DashboardIcon, roles: MANAGERS },
      { path: '/inbox', label: 'Thông báo', icon: BellIcon },
    ],
  },
  {
    key: 'van-hanh',
    label: 'Vận hành',
    items: [
      { path: '/courts', label: 'Quản lý sân', short: 'Sân', icon: CourtIcon },
      { path: '/bookings', label: 'Đặt sân', icon: CalendarIcon },
      { path: '/retail', label: 'Bán lẻ', icon: BagIcon },
      { path: '/customers', label: 'Khách hàng', icon: UsersIcon },
      { path: '/accessories', label: 'Dịch vụ & kho', icon: BoxIcon },
      { path: '/courts/layout', label: 'Sơ đồ mặt bằng', icon: MapIcon, roles: MANAGERS },
    ],
  },
  {
    key: 'thi-dau',
    label: 'Thi đấu',
    items: [
      { path: '/competition', label: 'Thi đấu', icon: TrophyIcon, needsCompetition: true },
      { path: '/competition/tournaments', label: 'Giải đấu', icon: BracketIcon, needsCompetition: true, prefix: true },
      { path: '/competition/sessions', label: 'Giao lưu', icon: ShuttlecockIcon, needsCompetition: true, prefix: true },
      { path: '/competition/players', label: 'Người chơi', icon: RacketIcon, needsCompetition: true, prefix: true },
      { path: '/competition/fees', label: 'Lệ phí online', icon: BanknoteIcon, needsCompetition: true, prefix: true, roles: ['admin', 'branch_manager', 'employee'] },
      { path: '/competition/reviews', label: 'Chờ duyệt', icon: CheckCircleIcon, needsCompetition: true, prefix: true, roles: MANAGERS },
    ],
  },
  {
    key: 'quan-ly',
    label: 'Quản lý',
    items: [
      { path: '/employees', label: 'Nhân viên', icon: BadgeIcon, roles: MANAGERS },
      { path: '/reports', label: 'Báo cáo', icon: ChartIcon, roles: MANAGERS },
      { path: '/history', label: 'Lịch sử', icon: HistoryIcon },
      { path: '/activity-log', label: 'Nhật ký hoạt động', icon: ListIcon, roles: MANAGERS },
      { path: '/audit', label: 'Nhật ký hệ thống', icon: ShieldIcon, roles: ['admin'] },
    ],
  },
  {
    key: 'he-thong',
    label: 'Hệ thống',
    items: [{ path: '/settings', label: 'Cài đặt', icon: CogIcon, roles: ['admin'] }],
  },
];

// Thanh dưới trên điện thoại: chọn sẵn theo việc làm hằng giờ của từng vai (trước đây lấy 4 mục đầu danh sách, nên admin
// có "Sơ đồ mặt bằng" — việc làm một lần — mà không có "Đặt sân"). Mục còn lại nằm trong "Thêm".
export const MOBILE_QUICK = {
  admin: ['/dashboard', '/courts', '/bookings', '/retail'],
  branch_manager: ['/dashboard', '/courts', '/bookings', '/retail'],
  employee: ['/courts', '/bookings', '/retail', '/customers'],
};

// Mục có `prefix` sáng cả ở các trang con (vd /competition/tournaments/abc), còn lại chỉ sáng đúng đường dẫn.
export const isItemActive = (item, pathname) => pathname === item.path || Boolean(item.prefix && pathname.startsWith(`${item.path}/`));

// Lọc theo vai + tính năng thi đấu; nhóm rỗng sau khi lọc thì bỏ hẳn (không để tiêu đề nhóm trơ trọi).
export function visibleGroupsFor(role, competitionOn) {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => (!item.roles || item.roles.includes(role)) && (!item.needsCompetition || competitionOn)),
  })).filter((group) => group.items.length > 0);
}

export function mobileQuickItems(role, groups) {
  const flat = groups.flatMap((g) => g.items);
  const wanted = MOBILE_QUICK[role] || [];
  const picked = wanted.map((p) => flat.find((i) => i.path === p)).filter(Boolean);
  return { quick: picked, overflow: flat.length - picked.length };
}

// Nhóm chứa trang đang mở — luôn mở dù người dùng từng thu gọn nó.
export function activeGroupKey(groups, pathname) {
  const g = groups.find((group) => group.items.some((item) => isItemActive(item, pathname)));
  return g ? g.key : null;
}

export const isGroupOpen = (key, closedKeys, activeKey) => key === activeKey || !closedKeys.includes(key);

// Mặc định (chưa từng bấm): thu gọn "Thi đấu" và "Quản lý". 20 mục × 44 px không vừa một màn 1366×768 dù gọn tới đâu;
// hai nhóm này ít dùng hằng giờ nhất, và nhóm chứa trang đang mở vẫn luôn tự mở.
export const DEFAULT_CLOSED = ['thi-dau', 'quan-ly'];

// Trạng thái thu gọn nhóm lưu ở localStorage dạng mảng key; chưa lưu → mặc định; dữ liệu hỏng → coi như mở hết.
export function parseClosedGroups(raw) {
  if (raw === null || raw === undefined) return [...DEFAULT_CLOSED];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((k) => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export const toggleGroup = (closedKeys, key) => (closedKeys.includes(key) ? closedKeys.filter((k) => k !== key) : [...closedKeys, key]);

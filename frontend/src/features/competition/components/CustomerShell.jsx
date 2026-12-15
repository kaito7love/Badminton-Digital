import React from 'react';
import CustomerLayout from '../../../layouts/CustomerLayout';
import FeatureStatusGate from './FeatureStatusGate';

// Khung các trang thi đấu của khách (07 mục 1.1): vỏ CustomerLayout, theo giao diện sáng / tối của app như phần cửa hàng. Trước đây có thêm một
// khung `dark` ép các thành phần dùng chung (Card, form, RatingCards…) luôn vẽ tối; các trang đã có cặp sáng/tối nên bỏ. Tính năng thi đấu
// tắt → báo rõ, không trang trắng.

export default function CustomerShell({ title, subtitle, eyebrow = 'Thi đấu', action, children }) {
  return (
    <CustomerLayout eyebrow={eyebrow} title={title} subtitle={subtitle} action={action}>
      <div className="text-slate-700 dark:text-slate-200">
        <FeatureStatusGate>{children}</FeatureStatusGate>
      </div>
    </CustomerLayout>
  );
}

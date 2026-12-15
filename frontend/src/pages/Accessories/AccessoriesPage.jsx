import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { roleOf } from '../../utils/roles';
import ProductsTab from './ProductsTab';
import GoodsReceiptTab from './GoodsReceiptTab';
import StockMovementsTab from './StockMovementsTab';
import SuppliersTab from './SuppliersTab';

import { PageHeader } from '../../components/UIComponents';
import { StoreIcon } from '../../components/icons';
const TABS = [
  { key: 'products', label: 'Sản phẩm' },
  { key: 'receipt', label: 'Nhập kho' },
  { key: 'movements', label: 'Lịch sử kho' },
  { key: 'suppliers', label: 'Nhà cung cấp', adminOnly: true },
];

export default function AccessoriesPage() {
  const { user } = useAuth();
  const isAdmin = roleOf(user) === 'admin';
  const [activeTab, setActiveTab] = useState('products');
  const branchName = user?.employee?.branch?.name;

  const visibleTabs = TABS.filter((t) => !t.adminOnly || isAdmin);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dịch vụ & kho"
        description="Phụ kiện cho thuê, nhập kho có phiếu, lịch sử tồn kho theo chi nhánh và nhà cung cấp."
        actions={branchName && (
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap">
            <StoreIcon className="h-4 w-4" /> Kho của: {branchName}
          </span>
        )}
      />

      <div className="hide-scrollbar flex gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {visibleTabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 transition ${
              activeTab === tab.key
                ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'products' && <ProductsTab onGoToReceiving={() => setActiveTab('receipt')} />}
      {activeTab === 'receipt' && <GoodsReceiptTab />}
      {activeTab === 'movements' && <StockMovementsTab />}
      {activeTab === 'suppliers' && isAdmin && <SuppliersTab />}
    </div>
  );
}

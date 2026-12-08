import { AppDrawer, type DrawerSection } from '@/components/app-drawer';

const SECTIONS: DrawerSection[] = [
  { name: 'index', title: 'Dashboard', icon: 'view-dashboard-outline' },
  { name: 'fast-billing', title: 'Fast Billing', icon: 'receipt-text-outline' },
  { name: 'products', title: 'Product', icon: 'package-variant-closed' },
  { name: 'categories', title: 'Category', icon: 'shape-outline' },
  { name: 'restock', title: 'Restock', icon: 'package-variant-plus' },
  { name: 'employees', title: 'Employee', icon: 'account-group-outline' },
  { name: 'vendors', title: 'Vendors', icon: 'truck-outline' },
  { name: 'orders', title: 'Orders', icon: 'clipboard-list-outline' },
  { name: 'dues', title: 'Dues', icon: 'cash-clock' },
  { name: 'bills', title: 'Bills', icon: 'file-document-outline' },
  { name: 'settings', title: 'App Settings', icon: 'cog-outline' },
];

export default function AdminLayout() {
  return <AppDrawer sections={SECTIONS} />;
}

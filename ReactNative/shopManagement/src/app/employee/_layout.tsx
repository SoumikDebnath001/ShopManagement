import { AppDrawer, type DrawerSection } from '@/components/app-drawer';

const SECTIONS: DrawerSection[] = [
  { name: 'index', title: 'Dashboard', icon: 'view-dashboard-outline' },
  { name: 'fast-billing', title: 'Fast Billing', icon: 'receipt-text-outline' },
  { name: 'products', title: 'Product', icon: 'package-variant-closed' },
  { name: 'categories', title: 'Category', icon: 'shape-outline' },
  { name: 'dues', title: 'Dues', icon: 'cash-clock' },
  { name: 'bills', title: 'Bills', icon: 'file-document-outline' },
  { name: 'orders', title: 'Orders', icon: 'clipboard-list-outline' },
  { name: 'restock', title: 'Restock', icon: 'package-variant-plus' },
  { name: 'notes', title: 'Notes', icon: 'note-text-outline' },
  { name: 'profile', title: 'My Profile', icon: 'account-circle-outline' },
];

export default function EmployeeLayout() {
  return <AppDrawer sections={SECTIONS} />;
}

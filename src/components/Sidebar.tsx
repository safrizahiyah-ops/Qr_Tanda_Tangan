import {
  LayoutDashboard,
  PenTool,
  QrCode,
  ScanLine,
  Database,
  History,
  ShieldCheck,
  LogOut,
  X,
} from 'lucide-react';
import type { NavTab, UserRole } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userName: string;
  userEmail: string;
  userRole: UserRole;
  onLogout: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create', label: 'Buat Tanda Tangan', icon: PenTool },
  { id: 'qr', label: 'Generator QR Code', icon: QrCode },
  { id: 'verify', label: 'Verifikasi QR Code', icon: ScanLine },
  { id: 'database', label: 'Database Tanda Tangan', icon: Database },
  { id: 'audit', label: 'Riwayat & Hak Akses', icon: History },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  userName,
  userEmail,
  userRole,
  onLogout,
}: SidebarProps) {
  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#064E3B] text-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 px-5 py-5 border-b border-emerald-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B664F] border border-[#C8A13E]/40">
            <ShieldCheck className="h-5 w-5 text-[#E7D5A3]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white truncate">
              SIGNATURE QR
            </p>
            <p className="text-[11px] text-[#E7D5A3] truncate">
              Generator &amp; Verifikasi
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="lg:hidden rounded-lg p-1.5 text-emerald-200 hover:bg-emerald-800 hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-white text-emerald-950'
                  : 'text-emerald-100/90 hover:bg-emerald-800/80 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[#916D1D]' : 'text-emerald-300/90'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Gold hairline divider + Operator profile */}
      <div className="border-t border-emerald-800/80 p-4">
        <div className="px-2 pb-3">
          <p className="text-sm font-semibold text-white truncate">{userName}</p>
          <p className="mt-0.5 text-xs text-emerald-200/80 truncate">{userEmail}</p>
          <p className="mt-1 text-[11px] font-medium text-[#E7D5A3]">
            {userRole === 'super_admin' ? 'Super Admin' : 'Operator'}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-900/60 px-3 py-2 text-xs font-medium text-emerald-100 transition-colors hover:bg-emerald-800 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar Sistem
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-emerald-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}

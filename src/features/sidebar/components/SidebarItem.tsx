import { ReactNode } from 'react';
import { Plus } from 'lucide-react';

interface SidebarItemProps {
  label: string;
  sub: string;
  icon?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}

export function SidebarItem({ label, sub, icon, onClick, disabled }: SidebarItemProps) {
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      aria-label={`${label}: ${sub}`}
      aria-disabled={disabled}
      className={`w-full flex justify-between items-center bg-panel p-4 rounded-xl border ${
        disabled
          ? 'border-line opacity-50 cursor-not-allowed'
          : 'border-line hover:border-line focus-visible:ring-2 focus-visible:ring-[var(--focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--panel)]'
      } transition-all group `}
    >
      <div className="text-left">
        <div className="text-[14px] font-bold text-fg  ">{label}</div>
        <div className="text-[13px] text-dim font-mono">{sub}</div>
      </div>
      <div className="p-1.5 bg-panel rounded-lg group-hover:bg-straw group-hover:text-ink transition-colors flex items-center justify-center">
        {icon ?? <Plus size={14} />}
      </div>
    </button>
  );
}

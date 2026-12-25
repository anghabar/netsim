import { ReactNode } from 'react';

interface SidebarCardProps {
  children: ReactNode;
  className?: string;
}

export function SidebarCard({ children, className = '' }: SidebarCardProps) {
  return (
    <div
      className={`   border border-line  p-4 space-y-3 transition ${className}`}
    >
      {children}
    </div>
  );
}

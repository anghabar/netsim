import { type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'cyan' | 'purple' | 'pink';
    size?: 'sm' | 'md' | 'lg';
    glow?: boolean;
    dot?: boolean;
    children?: ReactNode;
}

const variantStyles = {
    default: 'bg-panel text-fg border-line',
    success: 'bg-raised text-ok border-ok ',
    warning: 'bg-raised text-warn border-warn ',
    danger: 'bg-raised text-bad border-bad ',
    info: 'bg-raised text-link border-line ',
    accent: 'bg-raised text-link border-line ',
    cyan: 'bg-raised text-link border-line ',
    purple: 'bg-raised text-link border-line ',
    pink: 'bg-raised text-link border-line ',
};

const dotColors = {
    default: 'bg-mauve',
    success: 'bg-green ',
    warning: 'bg-orange ',
    danger: 'bg-red ',
    info: 'bg-straw text-ink ',
    accent: 'bg-straw text-ink ',
    cyan: 'bg-straw text-ink ',
    purple: 'bg-straw text-ink ',
    pink: 'bg-straw text-ink ',
};

const sizeStyles = {
    sm: 'text-[13px] px-2 py-0.5 font-bold  ',
    md: 'text-[14px] px-2.5 py-0.5',
    lg: 'text-sm px-3 py-1',
};

export function Badge({
    variant = 'default',
    size = 'md',
    glow = false,
    dot = false,
    children,
    className,
    ...props
}: BadgeProps & { variant?: keyof typeof variantStyles }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 font-medium rounded-full border transition-all duration-300',
                variantStyles[variant as keyof typeof variantStyles],
                sizeStyles[size],
                glow && 'animate-neon-pulse',
                className
            )}
            {...props}
        >
            {dot && <span className={cn('w-1.5 h-1.5 rounded-full', dotColors[variant as keyof typeof dotColors] || dotColors.default)} />}
            {children}
        </span>
    );
}

import { type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'cyan' | 'purple' | 'pink';
    size?: 'sm' | 'md' | 'lg';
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
    default: 'bg-straw',
    success: 'bg-green ',
    warning: 'bg-orange ',
    danger: 'bg-red ',
    info: 'bg-select text-fg ',
    accent: 'bg-select text-fg ',
    cyan: 'bg-select text-fg ',
    purple: 'bg-select text-fg ',
    pink: 'bg-select text-fg ',
};

const sizeStyles = {
    sm: 'text-[13px] px-2 py-0.5 font-bold  ',
    md: 'text-[14px] px-2.5 py-0.5',
    lg: 'text-sm px-3 py-1',
};

export function Badge({
    variant = 'default',
    size = 'md',
    dot = false,
    children,
    className,
    ...props
}: BadgeProps & { variant?: keyof typeof variantStyles }) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 font-medium border transition-all duration-300',
                variantStyles[variant as keyof typeof variantStyles],
                sizeStyles[size],
                className
            )}
            {...props}
        >
            {dot && <span className={cn('w-1.5 h-1.5', dotColors[variant as keyof typeof dotColors] || dotColors.default)} />}
            {children}
        </span>
    );
}

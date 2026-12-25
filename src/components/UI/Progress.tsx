import React from 'react';
import { cn } from '../../utils/cn';

interface ProgressProps {
    value: number;
    max?: number;
    variant?: 'cyan' | 'purple' | 'pink' | 'success' | 'warning' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    showValue?: boolean;
    className?: string;
    animated?: boolean;
}

export const Progress: React.FC<ProgressProps> = ({
    value,
    max = 100,
    variant = 'cyan',
    size = 'md',
    showValue = false,
    className,
    animated = true,
}) => {
    const percentage = Math.min(Math.max((value / max) * 100, 0), 100);

    const variants = {
        cyan: 'bg-green',
        purple: 'bg-green',
        pink: 'bg-green',
        success: 'bg-green ',
        warning: 'bg-orange ',
        danger: 'bg-red ',
    };

    const sizes = {
        sm: 'h-1',
        md: 'h-2',
        lg: 'h-4',
    };

    return (
        <div className={cn('w-full', className)}>
            {showValue && (
                <div className="flex justify-between items-center mb-2 px-1">
                    <span className="text-[14px] font-semibold text-dim">Progress</span>
                    <span className="text-[14px] font-bold text-fg">{Math.round(percentage)}%</span>
                </div>
            )}
            <div className={cn(
                'w-full bg-raised rounded-full overflow-hidden border border-line ',
                sizes[size]
            )}>
                <div
                    className={cn(
                        'h-full rounded-full transition-all duration-500 ease-out relative',
                        variants[variant],
                        animated && 'after:absolute after:inset-0 after:animate-shimmer after:translate-x-[-100%]'
                    )}
                    style={{ width: `${percentage}%` }}
                />
            </div>
        </div>
    );
};

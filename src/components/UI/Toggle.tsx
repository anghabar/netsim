import React from 'react';
import { cn } from '../../utils/cn';

interface ToggleProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label?: string;
    variant?: 'cyan' | 'purple' | 'pink';
    size?: 'sm' | 'md' | 'lg';
    disabled?: boolean;
    className?: string;
    'aria-label'?: string;
    'aria-labelledby'?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
    checked,
    onChange,
    label,
    variant = 'cyan',
    size = 'md',
    disabled = false,
    className,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
}) => {
    const variants = {
        cyan: 'bg-green',
        purple: 'bg-green',
        pink: 'bg-green',
    };

    const sizes = {
        sm: { track: 'w-8 h-4', thumb: 'w-3 h-3', translate: 'translate-x-4' },
        md: { track: 'w-10 h-5', thumb: 'w-4 h-4', translate: 'translate-x-5' },
        lg: { track: 'w-14 h-7', thumb: 'w-6 h-6', translate: 'translate-x-7' },
    };

    return (
        <label className={cn(
            'flex items-center gap-3 cursor-pointer group',
            disabled && 'opacity-50 cursor-not-allowed',
            className
        )}>
            {label && (
                <span className="text-sm font-medium text-fg group-hover:text-fg transition-colors">
                    {label}
                </span>
            )}
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
                disabled={disabled}
                className="relative inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
                onClick={() => !disabled && onChange(!checked)}
            >
                <div className={cn(
                    'transition-all duration-300 border border-line',
                    sizes[size].track,
                    checked ? variants[variant] : 'bg-raised group-hover:bg-raised'
                )} />
                <div className={cn(
                    'absolute left-0.5 bg-fg transition-all duration-300',
                    sizes[size].thumb,
                    checked ? sizes[size].translate : 'translate-x-0'
                )} />
            </button>
        </label>
    );
};

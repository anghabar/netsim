
import React from 'react';
import { cn } from '../../utils/cn';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
    variant?: 'default' | 'elevated' | 'interactive' | 'neon' | 'glass-panel' | 'glass-panel-dark' | 'none';
    glow?: boolean;
    glowColor?: 'cyan' | 'purple' | 'pink';
    children: React.ReactNode;
}

export const GlassCard: React.FC<GlassCardProps> = ({
    variant = 'default',
    glow = false,
    glowColor = 'cyan',
    className,
    children,
    ...props
}) => {

    const variants = {
        default: 'glass-card',
        elevated: 'glass-card bg-raised',
        interactive: 'glass-card hover:bg-raised hover:border-line transition-all duration-300 cursor-pointer active:scale-[0.98]',
        neon: 'glass-card border-line ',
        'glass-panel': 'glass-panel',
        'glass-panel-dark': 'glass-panel-dark',
        none: ''
    };

    const glowStyles = {
        cyan: ' border-line',
        purple: ' border-line',
        pink: ' border-line',
    };

    return (
        <div
            className={cn(
                'rounded-2xl transition-all duration-500',
                variants[variant],
                glow && glowStyles[glowColor],
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};

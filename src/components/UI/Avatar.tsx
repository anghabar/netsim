import React from 'react';
import { User } from 'lucide-react';
import { cn } from '../../utils/cn';

interface AvatarProps {
    src?: string;
    alt?: string;
    fallback?: React.ReactNode;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    variant?: 'cyan' | 'purple' | 'pink' | 'premium';
    status?: 'online' | 'offline' | 'busy' | 'away';
    className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
    src,
    alt,
    fallback,
    size = 'md',
    variant = 'cyan',
    status,
    className,
}) => {
    const sizes = {
        xs: 'w-6 h-6 text-[13px]',
        sm: 'w-8 h-8 text-[14px]',
        md: 'w-10 h-10 text-sm',
        lg: 'w-12 h-12 text-base',
        xl: 'w-16 h-16 text-lg',
    };

    const iconSizes = { xs: 12, sm: 16, md: 20, lg: 24, xl: 32 };

    const variants = {
        cyan: ' ',
        purple: ' ',
        pink: ' ',
        premium: '  ',
    };

    const statusColors = {
        online: 'bg-green ',
        offline: 'bg-mauve',
        busy: 'bg-red ',
        away: 'bg-orange ',
    };

    const statusSizes = {
        xs: 'w-1.5 h-1.5 border border-line',
        sm: 'w-2 h-2 border-2 border-line',
        md: 'w-2.5 h-2.5 border-2 border-line',
        lg: 'w-3 h-3 border-2 border-line',
        xl: 'w-4 h-4 border-2 border-line',
    };

    return (
        <div className={cn('relative inline-flex flex-shrink-0', className)}>
            <div className={cn(
                'rounded-full flex items-center justify-center overflow-hidden border border-line transition-transform duration-300 hover:scale-110',
                sizes[size],
                !src && cn(' text-fg font-bold', variants[variant])
            )}>
                {src ? (
                    <img
                        src={src}
                        alt={alt || 'Avatar'}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    fallback || <User size={iconSizes[size]} />
                )}
            </div>

            {status && (
                <div className={cn(
                    'absolute bottom-0 right-0 rounded-full',
                    statusColors[status],
                    statusSizes[size]
                )} />
            )}
        </div>
    );
};

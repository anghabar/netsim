import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
    variant?: 'default' | 'error' | 'success' | 'cyan' | 'purple' | 'pink';
    leftIcon?: ReactNode;
    rightIcon?: ReactNode;
    label?: string;
    error?: string;
    hint?: string;
    size?: 'sm' | 'md' | 'lg';
}

const variantStyles = {
    default: 'focus:border-line ',
    cyan: 'focus:border-line ',
    purple: 'focus:border-line ',
    pink: 'focus:border-line ',
    error: 'border-bad focus:border-bad ',
    success: 'border-ok focus:border-ok ',
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
    (
        {
            variant = 'default',
            leftIcon,
            rightIcon,
            label,
            error,
            hint,
            className,
            id,
            size,
            ...props
        },
        ref
    ) => {
        const generatedId = useId();
        const inputId = id || generatedId;

        return (
            <div className="w-full">
                {label && (
                    <label
                        htmlFor={inputId}
                        className="block text-sm font-medium text-fg mb-1.5 ml-1"
                    >
                        {label}
                    </label>
                )}
                <div className="relative group">
                    {leftIcon && (
                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dim transition-colors group-focus-within:text-link">
                            {leftIcon}
                        </div>
                    )}
                    <input
                        ref={ref}
                        id={inputId}
                        className={cn(
                            'glass-input w-full transition-all duration-300',
                            'placeholder:text-dim',
                            'focus:outline-none focus:bg-raised',
                            size === 'sm' ? 'px-3 py-2 text-[13px]' :
                                size === 'lg' ? 'px-5 py-4 text-base' :
                                    'px-4 py-3 text-sm',
                            leftIcon && (size === 'sm' ? 'pl-9' : size === 'lg' ? 'pl-14' : 'pl-11'),
                            rightIcon && (size === 'sm' ? 'pr-9' : size === 'lg' ? 'pr-14' : 'pr-11'),
                            variantStyles[error ? 'error' : variant],
                            className
                        )}
                        {...props}
                    />
                    {rightIcon && (
                        <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-dim transition-colors group-focus-within:text-link">
                            {rightIcon}
                        </div>
                    )}
                </div>
                {(error || hint) && (
                    <p className={cn('mt-1.5 text-[14px] ml-1', error ? 'text-bad' : 'text-dim')}>
                        {error || hint}
                    </p>
                )}
            </div>
        );
    }
);

Input.displayName = 'Input';

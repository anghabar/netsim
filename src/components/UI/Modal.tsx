import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../utils/cn';
import { X } from 'lucide-react';

export interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    children: ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    showCloseButton?: boolean;
    closeOnBackdrop?: boolean;
    closeOnEscape?: boolean;
    className?: string;
}

const sizeStyles = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    full: 'max-w-4xl',
};

export function Modal({
    isOpen,
    onClose,
    title,
    children,
    size = 'md',
    showCloseButton = true,
    closeOnBackdrop = true,
    closeOnEscape = true,
    className,
}: ModalProps) {
    const modalRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen || !closeOnEscape) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose, closeOnEscape]);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => { document.body.style.overflow = ''; };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        // On close the focus goes back to where it was.
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        modalRef.current?.focus();
        return () => { if (opener?.isConnected) opener.focus(); };
    }, [isOpen]);

    if (!isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true">
            <div
                className="absolute inset-0 bg-ink/70"
                onClick={closeOnBackdrop ? onClose : undefined}
            />
            <div
                ref={modalRef}
                tabIndex={-1}
                className={cn(
                    'relative w-full',
                    sizeStyles[size],
                    'rounded-lg border border-line-strong bg-panel text-fg shadow-lifted overflow-hidden',
                    'animate-scale-in',
                    className
                )}
            >

                {(title || showCloseButton) && (
                    <div className="flex items-center justify-between px-6 py-5 gap-3 border-b border-line">
                        {title && (
                            <h2 className="title text-xl">
                                {title}
                            </h2>
                        )}
                        {showCloseButton && (
                            <button
                                onClick={onClose}
                                className={cn(
                                    'btn-icon',
                                    !title && 'ml-auto'
                                )}
                            >
                                <X className="w-5 h-5" />
                            </button>
                        )}
                    </div>
                )}
                <div className="px-6 py-6 overflow-y-auto max-h-[80vh] scrollbar-thin">
                    {children}
                </div>
            </div>
        </div>,
        document.body
    );
}

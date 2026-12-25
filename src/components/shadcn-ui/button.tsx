import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { Loader2 } from "lucide-react"

const buttonVariants = cva(
    "inline-flex items-center justify-center whitespace-nowrap text-sm font-bold max-md:min-h-[44px] ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px",
    {
        variants: {
            variant: {
                default: "bg-straw text-ink border-2 border-ink hover:bg-orange",
                destructive:
                    "bg-raised text-bad border-2 border-bad hover:bg-bad hover:text-page",
                outline:
                    "border-2 border-line bg-raised hover:bg-straw hover:text-ink",
                secondary:
                    "bg-panel text-fg border-2 border-line hover:bg-straw hover:text-ink",
                ghost: "hover:bg-straw hover:text-ink",
                link: "text-link underline-offset-4 hover:underline",
                // NetSim Premium Variants
                premium: "premium-button text-fg border border-line",
                glass: "glass-button text-fg",
                neon: "bg-transparent border border-line text-link hover:bg-raised hover:border-line animate-neon-pulse",
                shimmer: "premium-button text-fg overflow-hidden relative after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer    "
            },
            size: {
                default: "h-10 px-5 py-2",
                sm: "h-9 rounded-md px-3",
                lg: "h-12 rounded-xl px-10 text-base font-semibold",
                icon: "h-10 w-10",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean
    loading?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, loading = false, children, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"
        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                disabled={props.disabled || loading}
                {...props}
            >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {children}
            </Comp>
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants }

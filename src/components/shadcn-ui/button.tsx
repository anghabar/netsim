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
                default: "bg-select text-fg border border-line-strong hover:bg-orange",
                destructive:
                    "bg-raised text-bad border border-bad hover:bg-bad hover:text-page",
                outline:
                    "border border-line bg-raised hover:bg-hover hover:text-fg",
                secondary:
                    "bg-panel text-fg border border-line hover:bg-hover hover:text-fg",
                ghost: "hover:bg-hover hover:text-fg",
                link: "text-link underline-offset-4 hover:underline",
                // NetSim Premium Variants
                premium: "premium-button text-on-accent border border-accent",
                glass: "glass-button text-fg",
                neon: "bg-transparent border border-line text-link hover:bg-raised hover:border-line",
                shimmer: "premium-button text-on-accent overflow-hidden relative after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer    "
            },
            size: {
                default: "h-10 px-5 py-2",
                sm: "h-9 px-3",
                lg: "h-12 px-10 text-base font-semibold",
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

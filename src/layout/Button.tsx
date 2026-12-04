import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";

const variants = {
  // The one main action on a screen: tinted with the accent
  primary:
    "border border-theme-primary/60 bg-theme-primary/15 text-theme-primary hover:bg-theme-primary/25 disabled:border-theme-border disabled:bg-theme-raised disabled:hover:bg-theme-raised",
  // Everything else: outlined, quieter
  secondary:
    "border border-theme-border bg-theme-raised text-theme-text hover:border-theme-secondary hover:text-theme-secondary disabled:hover:border-theme-border",
  // Destructive actions: an outline
  danger:
    "border border-theme-danger/60 bg-transparent text-theme-danger hover:bg-theme-danger/10 disabled:hover:bg-transparent",
};

export type ButtonVariant = keyof typeof variants;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

// forwardRef so Radix triggers (popovers, tooltips) can anchor to it
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", className, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      {...props}
      className={cn(
        "m-2 rounded-md px-3.5 py-1 font-semibold transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:text-theme-muted disabled:shadow-none disabled:active:scale-100",
        variants[variant],
        className,
      )}
    >
      {children}
    </button>
  );
});

export default Button;

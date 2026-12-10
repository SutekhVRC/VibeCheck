import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";

const variants = {
  // The one main action on a screen: a solid raised key, no outline, tinted
  // with the accent on hover (like the status bar and sidebar)
  primary:
    "bg-theme-raised text-theme-text hover:bg-theme-primary/15 disabled:hover:bg-theme-raised",
  // Everything else: the same key, a neutral hover
  secondary:
    "bg-theme-raised text-theme-text hover:bg-theme-text/[0.08] disabled:hover:bg-theme-raised",
  // Destructive actions: the same key in the danger colour
  danger:
    "bg-theme-raised text-theme-danger hover:bg-theme-danger/15 disabled:hover:bg-theme-raised",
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

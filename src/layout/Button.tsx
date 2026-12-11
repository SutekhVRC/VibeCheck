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

const sizes = {
  md: "m-2 px-3.5 py-1",
  // Inside a row or a field, beside what it acts on: no margin
  sm: "px-2.5 py-1 text-[12.5px]",
};

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

// forwardRef so Radix triggers (popovers, tooltips) can anchor to it
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", className, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-semibold transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:text-theme-muted disabled:shadow-none disabled:active:scale-100",
        sizes[size],
        variants[variant],
        className,
      )}
    >
      {children}
    </button>
  );
});

export default Button;

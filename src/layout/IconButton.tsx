import { tipAttrs } from "@/components/HoverTips";
import { ButtonHTMLAttributes, forwardRef } from "react";
import { cn } from "../lib/utils";

/*
 * The one square icon button, in the same family as Button: no outline,
 * quiet until hovered, accent only in what's pressed.
 */

const tones = {
  // Most icon buttons: just the icon until hovered
  quiet: "text-theme-muted hover:bg-theme-raised hover:text-theme-text",
  // A page's main icon action: a solid raised key
  key: "bg-theme-raised text-theme-text hover:bg-theme-primary/15 disabled:hover:bg-theme-raised",
  // Removing or deleting: red only on hover
  danger: "text-theme-muted hover:bg-theme-danger/15 hover:text-theme-danger",
};

const sizes = {
  xs: "h-5 w-5 rounded",
  sm: "h-7 w-7 rounded-md",
  md: "h-8 w-8 rounded-md",
};

export type IconButtonTone = keyof typeof tones;
export type IconButtonSize = keyof typeof sizes;

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Its tip, which is also its name for screen readers */
  tip?: string;
  hint?: string;
  tone?: IconButtonTone;
  size?: IconButtonSize;
  /** A toggle that's on: tinted with the accent */
  pressed?: boolean;
  /** Its menu or panel is open: held as if hovered */
  open?: boolean;
};

// forwardRef so Radix triggers (popovers, menus) can anchor to it
const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      tip,
      hint,
      tone = "quiet",
      size = "md",
      pressed,
      open,
      className,
      children,
      ...props
    },
    ref,
  ) {
    const tips = tip ? tipAttrs(tip, { hint }) : {};
    const button = (
      <button
        ref={ref}
        type="button"
        aria-label={tip}
        aria-pressed={pressed}
        {...(props.disabled ? {} : tips)}
        {...props}
        className={cn(
          "grid shrink-0 place-items-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent",
          sizes[size],
          tones[tone],
          open && "bg-theme-raised text-theme-text",
          pressed &&
            "bg-theme-primary/15 text-theme-primary hover:bg-theme-primary/20 hover:text-theme-primary",
          className,
        )}
      >
        {children}
      </button>
    );
    // A disabled button gets no pointer events: its tip goes on a wrapper
    return props.disabled && tip ? (
      <span className="inline-flex" {...tips}>
        {button}
      </span>
    ) : (
      button
    );
  },
);

export default IconButton;

/** A row in a small menu (a popover's list of actions) */
export const menuItem =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] text-theme-text transition-colors hover:bg-theme-surface disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

/** A menu row that deletes or removes something */
export const menuItemDanger = "text-theme-danger hover:bg-theme-danger/10";

/** The panel a small menu opens in (give it a width) */
export const menuPanel =
  "rounded-[10px] border-theme-border bg-theme-raised p-1 text-[13px] text-theme-text shadow-theme-pop";

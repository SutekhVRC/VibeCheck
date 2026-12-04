import { tipAttrs } from "@/components/HoverTips";
import { cn } from "@/lib/utils";
import { Plus, X } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";

export interface FreeTextOptionProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "onChange"
> {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  transform?: (input: string) => string;
  validator?: {
    re: RegExp;
    message: string;
  };
  disabled?: boolean;
  /** Values to mark with a warning colour, e.g. ones that match nothing */
  warnValues?: string[];
  /** Tooltip for a marked value */
  warnTooltip?: string;
  /** Extra content after a value's text and a tooltip for it, if any */
  decorate?: (value: string) => ValueDecoration | null | undefined;
}

/** What `decorate` adds to a value */
export type ValueDecoration = {
  /** Shown after the value's text, e.g. an icon */
  after?: React.ReactNode;
  /** The value's tooltip, unless it's marked with a warning */
  title?: string;
};

export const FreeTextOptions = React.forwardRef<
  HTMLDivElement,
  FreeTextOptionProps
>(
  (
    {
      values,
      onChange,
      placeholder = "Add item...",
      transform,
      validator,
      disabled = false,
      warnValues = [],
      warnTooltip,
      decorate,
      className,
      ...props
    },
    ref,
  ) => {
    const [inputValue, setInputValue] = React.useState("");
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const addItem = () => {
      const trimmed = inputValue.trim();
      const parsed = transform ? transform(trimmed) : trimmed;
      if (!parsed || disabled) return;
      if (values.includes(parsed)) {
        toast.error("Duplicate items not allowed");
        return;
      }
      if (validator && !validator.re.test(parsed)) {
        toast.error(`Invalid input: ${validator.message}`);
        return;
      }
      onChange([...values, parsed]);
      setInputValue("");
      if (inputRef.current) inputRef.current.focus();
    };

    const removeItem = (value: string) => {
      if (disabled) return;
      onChange(values.filter((v) => v !== value));
      if (inputRef.current) inputRef.current.focus();
    };

    const onKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addItem();
      } else if (e.key === "Backspace" && inputValue === "") {
        if (values.length === 0) return;
        e.preventDefault();
        removeItem(values[values.length - 1]);
      }
    };

    return (
      <div
        ref={ref}
        className={cn("flex flex-wrap items-center gap-1.5", className)}
        {...props}
      >
        {values.map((v) => {
          const warned = warnValues.includes(v);
          const decoration = decorate?.(v);
          const tip = warned ? warnTooltip : decoration?.title;
          return (
            <span
              key={v}
              className={cn(
                "group/chip inline-flex h-6 items-center gap-1 rounded-full bg-theme-raised pl-2.5 pr-1 text-xs text-theme-text",
                warned &&
                  "bg-theme-warning/15 text-theme-warning ring-1 ring-theme-warning/50",
              )}
              {...(tip ? tipAttrs(tip) : {})}
            >
              <span className="inline-flex max-w-[200px] items-center gap-1">
                <span className="truncate">{v}</span>
                {decoration?.after}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeItem(v);
                }}
                aria-label={`Remove ${v}`}
                className="grid h-4 w-4 place-items-center rounded-full text-theme-muted opacity-40 transition hover:bg-theme-danger/15 hover:text-theme-danger focus-visible:opacity-100 group-hover/chip:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}

        {/* Adding: a dashed chip that opens into a field */}
        <label className="inline-flex h-6 cursor-text items-center gap-1 rounded-full border border-dashed border-theme-border px-2 text-xs text-theme-muted transition-colors focus-within:border-solid focus-within:border-theme-primary focus-within:text-theme-text hover:border-theme-muted">
          <Plus className="h-3 w-3 shrink-0" />
          <input
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            disabled={disabled}
            size={Math.max(inputValue.length, placeholder.length, 3)}
            className="appearance-none bg-transparent text-theme-text outline-none placeholder:text-theme-muted"
          />
        </label>
      </div>
    );
  },
);
FreeTextOptions.displayName = "FreeTextOptions";

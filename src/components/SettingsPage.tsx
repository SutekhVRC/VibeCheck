import { tipAttrs } from "@/components/HoverTips";
import { SideList, SideListItem } from "@/components/SideList";
import { INVOKE } from "@/data/constants";
import type { StatusLight } from "@/extensions/types";
import IconButton from "@/layout/IconButton";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { invoke } from "@tauri-apps/api/core";
import { BookOpen, Search, X, type LucideIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { toast } from "sonner";

/*
 * A settings page: one surface. A title bar with Find a setting, an index
 * of the sections on the left (a SideList, like Graphs' and Stream
 * overlay's: icon and name; icons only when the window is narrow), and the sections one after another, each an icon tile and a
 * name with a line above it, no card around it.
 *
 * Rows are `SettingsRow`s: a small quiet icon (a tinted tile on every row
 * is too much; sections keep theirs), the label (its explanation in a
 * hover tip), a few muted words at most, and the control on the right.
 * Finding a setting hides the rows that don't match (and the sections
 * left empty); a section whose name matches keeps all its rows.
 */

type Icon = LucideIcon | ComponentType<{ className?: string }>;

export type SettingsSectionDef = {
  id: string;
  title: string;
  Icon: Icon;
  body: ReactNode;
  /** Beside the heading, on the right (e.g. a status) */
  aside?: ReactNode;
};

/** The lights, as on the status bar */
export const LIGHT: Record<StatusLight, string> = {
  ok: "bg-theme-success",
  partial: "bg-theme-warning",
  problem: "bg-theme-danger",
  off: "bg-theme-border",
};

const SearchContext = createContext("");
/** Whether the section's own name matches the search */
const SectionMatchContext = createContext(false);

const normalise = (s: string) => s.toLowerCase().trim();

/**
 * Whether every word searched for starts a word in `text` ("port" finds
 * "ports", not "reports")
 */
function matches(text: string, q: string) {
  const words = normalise(text).split(/[^\p{L}\p{N}]+/u);
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => words.some((w) => w.startsWith(part)));
}

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function SettingsPage({
  title,
  Icon,
  sections,
}: {
  title: string;
  Icon: Icon;
  sections: SettingsSectionDef[];
}) {
  const [query, setQuery] = useState("");
  const q = normalise(query);
  const [active, setActive] = useState<string | undefined>(sections[0]?.id);
  const [nothing, setNothing] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // While a jump's smooth scroll runs: the index stays on the section
  // chosen, rather than stepping through each one scrolled past
  const jumping = useRef<number | undefined>(undefined);

  // Ctrl+F finds a setting
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The index follows the section being read
  function spy() {
    const el = scroller.current;
    if (!el) return;
    const shown = [
      ...el.querySelectorAll<HTMLElement>("[data-section]"),
    ].filter((s) => s.offsetParent !== null);
    if (shown.length === 0) return;
    const top = el.getBoundingClientRect().top;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    let current = shown[0];
    for (const s of shown) {
      if (s.getBoundingClientRect().top - top <= 32) current = s;
    }
    if (atEnd) current = shown[shown.length - 1];
    setActive(current.dataset.section);
  }

  // While searching: back to the top, and whether anything is left
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = 0;
    const shown = [...el.querySelectorAll<HTMLElement>("[data-section]")].some(
      (s) => s.offsetParent !== null,
    );
    setNothing(!shown);
    spy();
  }, [q]);

  function onScroll() {
    if (jumping.current === undefined) {
      spy();
      return;
    }
    // The jump has ended once the scrolling stops for a moment
    window.clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => {
      jumping.current = undefined;
    }, 150);
  }

  // A wheel or key scroll during a jump ends it: the index follows again
  function endJump() {
    window.clearTimeout(jumping.current);
    jumping.current = undefined;
  }

  function jump(id: string) {
    const target = scroller.current?.querySelector(`[data-section="${id}"]`);
    endJump();
    if (!reduceMotion()) jumping.current = window.setTimeout(endJump, 150);
    target?.scrollIntoView({
      behavior: reduceMotion() ? "auto" : "smooth",
      block: "start",
    });
    setActive(id);
  }

  return (
    <SearchContext.Provider value={q}>
      <div className="flex h-full w-full min-w-0 flex-col text-left text-sm">
        <div className="flex shrink-0 items-center gap-3 border-b border-theme-border/60 pb-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-theme-primary/15 text-theme-primary">
            <Icon className="h-5 w-5" />
          </div>
          <h1 className="truncate text-xl font-bold text-theme-text">
            {title}
          </h1>
          <label className="theme-input ml-auto flex w-[clamp(10rem,30%,16rem)] cursor-text items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-theme-muted" />
            <input
              ref={search}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
              placeholder="Find a setting"
              aria-label="Find a setting"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-theme-muted"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
                aria-label="Clear"
                className="text-theme-muted hover:text-theme-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
        </div>

        <div className="flex min-h-0 flex-1">
          <SideList
            label="Sections"
            className="w-12 [@media(min-width:1100px)]:w-52"
          >
            {sections.map(({ id, title: name, Icon: SectionIcon }) => (
              <SideListItem
                key={id}
                selected={id === active}
                onClick={() => jump(id)}
                iconsWhenNarrow
                {...tipAttrs(name, { side: "right" })}
                icon={<SectionIcon className="h-4 w-4" />}
                label={name}
              />
            ))}
          </SideList>

          <div
            ref={scroller}
            onScroll={onScroll}
            onWheel={endJump}
            onKeyDown={endJump}
            onPointerDown={endJump}
            className="scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto pl-5 pr-4"
          >
            {/* Up a pixel: the scroller's top edge hides the line above the
                first section shown, whichever that is while searching */}
            <div className="-mt-px">
              {sections.map((s) => (
                <SettingsSection key={s.id} {...s} />
              ))}
            </div>
            {nothing && (
              <div className="py-10 text-center text-theme-muted">
                No setting matches &ldquo;{query.trim()}&rdquo;
              </div>
            )}
            <div className="h-6" />
          </div>
        </div>
      </div>
    </SearchContext.Provider>
  );
}

/** A section: an icon tile and a name with a line above, then its rows */
export function SettingsSection({
  id,
  title,
  Icon,
  body,
  aside,
}: SettingsSectionDef) {
  const q = useContext(SearchContext);
  const titleMatch = q !== "" && matches(title, q);
  return (
    <section
      data-section={id}
      aria-label={title}
      data-searching={q !== "" ? "" : undefined}
      data-title-match={titleMatch ? "" : undefined}
      // Set apart three ways: a rail down its side (starting under its
      // heading, so the two stay apart), room above it, and a heading in
      // the raised keys' colour that stays at the top while its rows
      // scroll under it
      className="settings-section relative mt-7 scroll-mt-1 pb-1 pl-3.5 before:absolute before:bottom-1 before:left-0 before:top-[3.4rem] before:w-[3px] before:rounded-full before:bg-theme-border/70 first:mt-1.5"
    >
      <h2 className="theme-panel-heading sticky top-0 z-[5] -ml-3.5 mb-1.5 flex items-center gap-2.5 rounded-[9px] bg-[linear-gradient(rgb(var(--theme-raised)/0.75),rgb(var(--theme-raised)/0.75))] py-2 pl-3.5 pr-3 text-base font-semibold text-theme-text">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-theme-primary/15 text-theme-primary">
          <Icon className="h-3.5 w-3.5" />
        </span>
        {title}
        {aside && (
          <span className="ml-auto min-w-0 text-xs font-normal">{aside}</span>
        )}
      </h2>
      <SectionMatchContext.Provider value={titleMatch}>
        {body}
      </SectionMatchContext.Provider>
    </section>
  );
}

/** A setting's explanation: text, and maybe a guide in the wiki */
export type SettingTip = string | { text: string; link?: string };

/**
 * One setting: a small quiet icon, label (tip on hover), a few muted words,
 * and the control on the right. Under the pointer the row lights up with a line on
 * its left. `light` puts a status light on the icon tile.
 */
export function SettingsRow({
  icon: RowIcon,
  label,
  tip,
  sub,
  subTone,
  light,
  lightTip,
  keywords,
  extra,
  below,
  children,
}: {
  icon: Icon;
  label: string;
  tip?: SettingTip;
  sub?: ReactNode;
  /** The words under the label in red (an error) */
  subTone?: "danger";
  light?: StatusLight;
  lightTip?: string;
  /** More words Find a setting matches */
  keywords?: string;
  /** Small things after the label, e.g. a marker icon */
  extra?: ReactNode;
  /** Under the row, lined up with the label: notes, warnings, a list */
  below?: ReactNode;
  children?: ReactNode;
}) {
  const q = useContext(SearchContext);
  const sectionMatch = useContext(SectionMatchContext);
  const tipText = typeof tip === "string" ? tip : tip?.text;
  const link = typeof tip === "object" ? tip.link : undefined;
  const words = [label, typeof sub === "string" ? sub : "", tipText, keywords]
    .filter(Boolean)
    .join(" ");
  const hidden = q !== "" && !sectionMatch && !matches(words, q);

  return (
    <div
      hidden={hidden}
      className="settings-row group/row -mx-2.5 rounded-md px-2.5 py-1.5"
    >
      <div className="flex min-h-8 items-center gap-3">
        <span
          className="relative grid h-[18px] w-[18px] shrink-0 place-items-center text-theme-muted transition-colors group-hover/row:text-theme-secondary"
          {...(light && lightTip ? tipAttrs(lightTip) : {})}
        >
          <RowIcon className="h-4 w-4" />
          {light && (
            <span
              className={cn(
                "absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-theme-surface",
                LIGHT[light],
                light === "ok" && "status-light-live",
              )}
            />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                "truncate text-theme-text",
                tipText && "cursor-help",
              )}
              {...(tipText ? tipAttrs(tipText, { title: label }) : {})}
            >
              {label}
            </span>
            {extra}
            {link && <GuideButton label={label} link={link} />}
          </div>
          {sub && (
            <div
              className={cn(
                // Starts with a capital, whatever wrote it
                "truncate text-xs first-letter:uppercase",
                subTone === "danger" ? "text-theme-danger" : "text-theme-muted",
              )}
            >
              {sub}
            </div>
          )}
        </div>
        {children && (
          <div className="flex shrink-0 items-center gap-2">{children}</div>
        )}
      </div>
      {below && <div className="pl-[30px]">{below}</div>}
    </div>
  );
}

function GuideButton({ label, link }: { label: string; link: string }) {
  async function open() {
    try {
      await invoke(INVOKE.OPEN_BROWSER, { link });
    } catch (e) {
      toast.error(`Could not open browser\n${errorText(e)}`);
    }
  }
  return (
    <IconButton
      size="xs"
      onClick={open}
      aria-label={`Open the guide for ${label}`}
      {...tipAttrs("Open the guide for this setting")}
      className="opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100"
    >
      <BookOpen className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/**
 * Content in a section that isn't a row (a picker, an app's own
 * settings): hidden while searching unless the section's name matches.
 */
export function SettingsBlock({
  keywords,
  children,
}: {
  keywords?: string;
  children: ReactNode;
}) {
  const q = useContext(SearchContext);
  const sectionMatch = useContext(SectionMatchContext);
  const hidden = q !== "" && !sectionMatch && !matches(keywords ?? "", q);
  return (
    <div hidden={hidden} className="settings-block py-2">
      {children}
    </div>
  );
}

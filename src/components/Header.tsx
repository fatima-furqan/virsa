import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
  Map as MapIcon,
  Menu,
  Moon,
  PlusCircle,
  Sun,
  X,
} from 'lucide-react';
import { CATEGORY_SUBCATEGORIES, MAIN_CATEGORIES } from '../data/categories';
import {
  UI_TEXT,
  translateCategory,
  translateSubCategory,
} from '../data/i18n';
import type { MainCategory, ThemeMode, UiLang } from '../types';

export type ActiveView = 'browse' | 'submit' | 'map';

interface HeaderProps {
  activeView: ActiveView;
  selectedMainCategory: 'All' | MainCategory;
  selectedSubCategory: string;
  uiLang: UiLang;
  theme: ThemeMode;
  onNavigateView: (view: ActiveView) => void;
  onSelectCategory: (main: 'All' | MainCategory, sub?: string) => void;
  onToggleUrdu: () => void;
  onToggleTheme: () => void;
}

function VirsaLogoMark() {
  return (
    <svg
      width="34"
      height="40"
      viewBox="0 0 34 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Outer Mehrab arch */}
      <path
        d="M3 37V17C3 9.2 9.4 4.2 17 2C24.6 4.2 31 9.2 31 17V37H3Z"
        fill="var(--virsa-primary)"
        stroke="var(--virsa-highlight)"
        strokeWidth="1.6"
      />
      {/* Inner delicate arch highlight */}
      <path
        d="M6.5 34V17.5C6.5 11.4 11.1 7.6 17 5.8C22.9 7.6 27.5 11.4 27.5 17.5V34"
        stroke="var(--virsa-highlight)"
        strokeOpacity="0.45"
        strokeWidth="1"
      />
      {/* Small heritage lantern suspended inside the mehrab */}
      <line
        x1="17"
        y1="6.5"
        x2="17"
        y2="13"
        stroke="var(--virsa-highlight)"
        strokeWidth="1.3"
      />
      <path
        d="M13 17C13 14.8 14.8 13.2 17 13.2C19.2 13.2 21 14.8 21 17L20 26.5H14L13 17Z"
        fill="var(--virsa-accent)"
        stroke="var(--virsa-highlight)"
        strokeWidth="1.2"
      />
      <circle cx="17" cy="20" r="2.1" fill="#FAF6EE" />
      <line
        x1="12.5"
        y1="27.5"
        x2="21.5"
        y2="27.5"
        stroke="var(--virsa-highlight)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Header({
  activeView,
  selectedMainCategory,
  selectedSubCategory,
  uiLang,
  theme,
  onNavigateView,
  onSelectCategory,
  onToggleUrdu,
  onToggleTheme,
}: HeaderProps) {
  const t = UI_TEXT[uiLang];
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [hoveredMain, setHoveredMain] = useState<MainCategory>('Food');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedCat, setMobileExpandedCat] = useState<MainCategory | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCategoriesOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function pickCategory(main: 'All' | MainCategory, sub = 'All') {
    onSelectCategory(main, sub);
    onNavigateView('browse');
    setCategoriesOpen(false);
    setMobileMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 bg-[var(--virsa-bg)]/95 backdrop-blur-md border-b border-[var(--virsa-border)] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        {/* Left: Virsa Logo + Wordmark + Slogan */}
        <button
          type="button"
          onClick={() => {
            onSelectCategory('All', 'All');
            onNavigateView('browse');
            setMobileMenuOpen(false);
          }}
          className="flex items-center gap-3 text-start group cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--virsa-primary)] shrink-0"
        >
          <VirsaLogoMark />
          <div className="flex flex-col">
            <span
              className={`font-semibold tracking-tight text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)] leading-none ${
                uiLang === 'ur' ? 'font-urdu text-2xl pb-1' : 'font-brand text-3xl'
              }`}
            >
              {t.brandName}
            </span>
            <span className="text-[11px] text-[var(--virsa-text-muted)] leading-snug mt-0.5">
              {t.slogan}
            </span>
          </div>
        </button>

        {/* Desktop Right Menu (exact order: Categories, Submit Heritage, Map, Urdu toggle, Dark/Light toggle) */}
        <nav
          aria-label="Primary"
          className="hidden lg:flex items-center gap-2 text-sm font-medium"
        >
          {/* 1. Categories Dropdown */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setCategoriesOpen((prev) => !prev)}
              aria-expanded={categoriesOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeView === 'browse' && selectedMainCategory !== 'All'
                  ? 'bg-[var(--virsa-surface-alt)] text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]'
                  : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
              }`}
            >
              <span>{t.navCategories}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${
                  categoriesOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {categoriesOpen && (
              <div
                className={`absolute top-full mt-2 w-[30rem] rounded-xl virsa-card p-3 z-50 ${
                  uiLang === 'ur' ? 'right-0' : 'left-0'
                }`}
              >
                <div className="flex items-center justify-between px-2 pb-2 mb-2 border-b border-[var(--virsa-border)]">
                  <button
                    type="button"
                    onClick={() => pickCategory('All', 'All')}
                    className={`text-xs font-semibold px-2.5 py-1.5 rounded-md cursor-pointer transition-colors ${
                      selectedMainCategory === 'All'
                        ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                        : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
                    }`}
                  >
                    {t.navAllCategories}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Main categories list */}
                  <div className="space-y-1 border-e border-[var(--virsa-border)] pe-2">
                    {MAIN_CATEGORIES.map((cat) => {
                      const active = hoveredMain === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onMouseEnter={() => setHoveredMain(cat)}
                          onFocus={() => setHoveredMain(cat)}
                          onClick={() => pickCategory(cat, 'All')}
                          className={`w-full text-start px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-between ${
                            active
                              ? 'bg-[var(--virsa-surface-alt)] text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]'
                              : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
                          }`}
                        >
                          <span>{translateCategory(cat, uiLang)}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sub-categories for the hovered/active main category */}
                  <div className="space-y-1 ps-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                      {translateCategory(hoveredMain, uiLang)}
                    </div>
                    {CATEGORY_SUBCATEGORIES[hoveredMain].map((sub) => {
                      const isPicked =
                        selectedMainCategory === hoveredMain &&
                        selectedSubCategory === sub;
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => pickCategory(hoveredMain, sub)}
                          className={`w-full text-start px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                            isPicked
                              ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                              : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
                          }`}
                        >
                          {translateSubCategory(sub, uiLang)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Submit Heritage */}
          <button
            type="button"
            onClick={() => onNavigateView('submit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeView === 'submit'
                ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.navSubmit}</span>
          </button>

          {/* 3. Map */}
          <button
            type="button"
            onClick={() => onNavigateView('map')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeView === 'map'
                ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                : 'text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
            }`}
          >
            <MapIcon className="w-4 h-4" />
            <span>{t.navMap}</span>
          </button>

          {/* 4. Urdu Toggle */}
          <button
            type="button"
            onClick={onToggleUrdu}
            aria-label="Toggle Urdu or English"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--virsa-border)] transition-colors whitespace-nowrap cursor-pointer ${
              uiLang === 'ur'
                ? 'bg-[var(--virsa-accent)] text-white border-transparent'
                : 'bg-[var(--virsa-surface)] text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className={uiLang === 'en' ? 'font-urdu text-sm leading-none' : 'text-xs font-semibold'}>
              {t.navUrduToggle}
            </span>
          </button>

          {/* 5. Dark / Light Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? t.navThemeLight : t.navThemeDark}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)] transition-colors whitespace-nowrap cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-[var(--virsa-highlight)]" />
                <span className="text-xs">{t.navThemeLight}</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-[var(--virsa-primary)]" />
                <span className="text-xs">{t.navThemeDark}</span>
              </>
            )}
          </button>
        </nav>

        {/* Mobile Hamburger Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          className="lg:hidden p-2.5 rounded-lg border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text)] hover:bg-[var(--virsa-surface-alt)] cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Collapsible Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[var(--virsa-border)] bg-[var(--virsa-surface)] px-4 py-4 space-y-3">
          {/* Categories Accordion */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]">
                {t.navCategories}
              </span>
              <button
                type="button"
                onClick={() => pickCategory('All', 'All')}
                className="text-xs font-medium text-[var(--virsa-accent)] underline underline-offset-4 cursor-pointer"
              >
                {t.navAllCategories}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {MAIN_CATEGORIES.map((cat) => {
                const expanded = mobileExpandedCat === cat;
                return (
                  <div
                    key={cat}
                    className="rounded-lg border border-[var(--virsa-border)] bg-[var(--virsa-bg)]/60 overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-3 py-2">
                      <button
                        type="button"
                        onClick={() => pickCategory(cat, 'All')}
                        className="text-sm font-medium text-[var(--virsa-text)] text-start flex-1 cursor-pointer"
                      >
                        {translateCategory(cat, uiLang)}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMobileExpandedCat(expanded ? null : cat)
                        }
                        aria-label={`Toggle subcategories for ${cat}`}
                        className="p-1 text-[var(--virsa-text-muted)] cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                    {expanded && (
                      <div className="px-3 pb-2.5 flex flex-wrap gap-1.5 border-t border-[var(--virsa-border)] pt-2">
                        {CATEGORY_SUBCATEGORIES[cat].map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => pickCategory(cat, sub)}
                            className="px-2.5 py-1 text-xs rounded-md bg-[var(--virsa-surface)] border border-[var(--virsa-border)] text-[var(--virsa-text)] hover:border-[var(--virsa-primary)] cursor-pointer"
                          >
                            {translateSubCategory(sub, uiLang)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--virsa-border)]">
            <button
              type="button"
              onClick={() => {
                onNavigateView('submit');
                setMobileMenuOpen(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                activeView === 'submit'
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                  : 'bg-[var(--virsa-bg)] border border-[var(--virsa-border)] text-[var(--virsa-text)]'
              }`}
            >
              <PlusCircle className="w-4 h-4" />
              <span>{t.navSubmit}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateView('map');
                setMobileMenuOpen(false);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                activeView === 'map'
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)]'
                  : 'bg-[var(--virsa-bg)] border border-[var(--virsa-border)] text-[var(--virsa-text)]'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              <span>{t.navMap}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleUrdu();
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--virsa-border)] bg-[var(--virsa-bg)] text-[var(--virsa-text)] text-xs font-medium cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t.navUrduToggle}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--virsa-border)] bg-[var(--virsa-bg)] text-[var(--virsa-text)] text-xs font-medium cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[var(--virsa-highlight)]" />
                  <span>{t.navThemeLight}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[var(--virsa-primary)]" />
                  <span>{t.navThemeDark}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

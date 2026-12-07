import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PREVIEW_SLIDES, type AppScreen } from '../../types/navigation';

interface PreviewSlideSwitcherProps {
  currentScreen: AppScreen;
  onSelectScreen: (screen: AppScreen) => void;
}

export const PreviewSlideSwitcher: React.FC<PreviewSlideSwitcherProps> = ({
  currentScreen,
  onSelectScreen,
}) => {
  const activeSlideScreen: AppScreen =
    currentScreen === 'search-history'
      ? 'ai-search'
      : currentScreen === 'wishlist'
        ? 'home'
        : currentScreen;

  const currentIndex = PREVIEW_SLIDES.findIndex(
    (slide) => slide.id === activeSlideScreen
  );
  const safeIndex = currentIndex === -1 ? 0 : currentIndex;

  const handlePrev = () => {
    const prevIndex =
      (safeIndex - 1 + PREVIEW_SLIDES.length) % PREVIEW_SLIDES.length;
    onSelectScreen(PREVIEW_SLIDES[prevIndex].id);
  };

  const handleNext = () => {
    const nextIndex = (safeIndex + 1) % PREVIEW_SLIDES.length;
    onSelectScreen(PREVIEW_SLIDES[nextIndex].id);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isInputFocused =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (isInputFocused) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        const prevIndex =
          (safeIndex - 1 + PREVIEW_SLIDES.length) % PREVIEW_SLIDES.length;
        onSelectScreen(PREVIEW_SLIDES[prevIndex].id);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        const nextIndex = (safeIndex + 1) % PREVIEW_SLIDES.length;
        onSelectScreen(PREVIEW_SLIDES[nextIndex].id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSelectScreen, safeIndex]);

  return (
    <nav
      aria-label="Preview screen slides"
      className={`${
        currentScreen === 'home' || currentScreen === 'wishlist'
          ? 'hidden min-[420px]:block'
          : 'fixed bottom-3 left-1/2 -translate-x-1/2 min-[420px]:static min-[420px]:translate-x-0'
      } z-30 min-[420px]:mt-3.5 max-w-[calc(100vw-24px)] shrink-0`}
    >
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D0D0D] border border-white/15">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous screen slide"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] active:scale-[0.96] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {PREVIEW_SLIDES.map((slide) => {
            const isActive = slide.id === activeSlideScreen;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => onSelectScreen(slide.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.97] ${
                  isActive
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#A0A0A0] hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span
                  className={`tabular-nums text-[10.5px] ${
                    isActive ? 'text-black/65' : 'text-[#737373]'
                  }`}
                >
                  {slide.index}
                </span>
                <span>{slide.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next screen slide"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#A0A0A0] hover:text-white hover:bg-white/[0.06] active:scale-[0.96] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </nav>
  );
};

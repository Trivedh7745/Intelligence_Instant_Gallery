import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Home, Folder, User } from 'lucide-react';
import type { HomeTabId } from '../../types/navigation';

interface HomeBottomNavProps {
  activeTab: HomeTabId;
  onSelectTab: (tab: HomeTabId) => void;
}

interface NavItemConfig {
  id: HomeTabId;
  label: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', label: 'Home' },
  { id: 'vault', label: 'Vault' },
  { id: 'folder', label: 'Folder' },
  { id: 'profile', label: 'Profile' },
];

const VaultShieldIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2.75 4.5 6v5.45c0 4.65 3.18 8.78 7.5 9.8 4.32-1.02 7.5-5.15 7.5-9.8V6L12 2.75Z" />
    <path d="M12 9.5v4" />
  </svg>
);

export const HomeBottomNav: React.FC<HomeBottomNavProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const renderIcon = (id: HomeTabId, isSelected: boolean) => {
    const iconClass = `w-[16px] h-[16px] transition-colors duration-150 ${
      isSelected ? 'text-black' : 'text-[#A0A0A0]'
    }`;

    switch (id) {
      case 'home':
        return <Home className={iconClass} strokeWidth={1.9} aria-hidden="true" />;
      case 'vault':
        return <VaultShieldIcon className={iconClass} />;
      case 'folder':
        return <Folder className={iconClass} strokeWidth={1.9} aria-hidden="true" />;
      case 'profile':
        return <User className={iconClass} strokeWidth={1.9} aria-hidden="true" />;
    }
  };

  return (
    <div
      className="shrink-0 w-full z-30 flex justify-center bg-black pt-1.5 px-3.5 pb-2.5 min-[420px]:pb-1"
    >
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto w-full rounded-[26px] bg-[#0B0B0B] border border-white/20 px-2 py-1"
      >
        <div className="grid grid-cols-4 items-center">
          {NAV_ITEMS.map((item) => {
            const isSelected = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isSelected ? 'page' : undefined}
                className="group relative flex flex-col items-center justify-center min-h-[44px] py-0.5 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.96] transition-transform"
              >
                <span className="relative flex items-center justify-center w-8 h-8">
                  {isSelected && (
                    <motion.span
                      layoutId="galleryx-bottom-nav-active"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.01 }
                          : { type: 'spring', stiffness: 460, damping: 36 }
                      }
                      className="absolute inset-0 rounded-full bg-white"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center">
                    {renderIcon(item.id, isSelected)}
                  </span>
                </span>

                <span
                  className={`mt-0.5 text-[10px] leading-none tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 ${
                    isSelected
                      ? 'text-white font-semibold'
                      : 'text-[#A0A0A0] font-medium group-hover:text-white/85'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

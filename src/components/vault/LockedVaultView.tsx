import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Fingerprint, Lock } from 'lucide-react';

interface LockedVaultViewProps {
  onUnlock: () => void;
}

export const LockedVaultView: React.FC<LockedVaultViewProps> = ({
  onUnlock,
}) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.section
      key="locked-vault-view"
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      aria-label="Locked Secure Vault"
      className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8"
    >
      <div className="w-16 h-16 rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center text-white">
        <Lock className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
      </div>

      <h2 className="mt-5 text-[18px] font-semibold text-white tracking-[-0.01em]">
        Secure Vault
      </h2>

      <p className="mt-2 max-w-[28ch] text-[14px] leading-[1.45] text-[#A0A0A0]">
        Your private memories are protected.
      </p>

      <button
        type="button"
        onClick={onUnlock}
        className="unlock-vault-button mt-7 min-h-[48px] px-7 rounded-full bg-white text-black text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#EAEAEA] active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black whitespace-nowrap"
      >
        <Fingerprint
          className="w-[18px] h-[18px] text-black shrink-0"
          strokeWidth={1.85}
          aria-hidden="true"
        />
        <span>Unlock Vault</span>
      </button>
    </motion.section>
  );
};

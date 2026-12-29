import React from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenInstallModal: () => void;
  className?: string;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  onOpenInstallModal,
  className = '',
  label = "Installer l'app",
}) => {
  const { isInstalled, isInstallable, installWithStatus } = usePWAInstall();

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const status = await installWithStatus();
      if (status === 'accepted') return;
    }
    onOpenInstallModal();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={
        className ||
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white text-xs font-extrabold transition shadow-xs active:scale-95 shrink-0'
      }
      title={isInstallable ? "Installer DENJXZ12 BET sur votre téléphone" : "Voir comment installer DENJXZ12 BET"}
    >
      <Download className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
};

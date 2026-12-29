import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  X,
  User,
  Camera,
  Upload,
  Check,
  Crown,
  Phone,
  Mail,
  Save,
  CheckCircle2,
  Link as LinkIcon,
  RotateCcw,
  AlertCircle
} from 'lucide-react';
import { formatVipDate } from '../utils/vipAccess';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSubscriptionModal?: () => void;
}

const PRESET_AVATARS = [
  { id: 'striker', label: 'Buteur 1', initials: 'B1', gradient: 'from-[#0A84FF] to-[#005CE6]' },
  { id: 'gamer', label: 'FIFA Pro', initials: 'FP', gradient: 'from-indigo-500 to-blue-700' },
  { id: 'coach', label: 'Coach', initials: 'CH', gradient: 'from-emerald-500 to-teal-700' },
  { id: 'keeper', label: 'Gardien', initials: 'GK', gradient: 'from-sky-500 to-cyan-700' },
  { id: 'vip', label: 'VIP', initials: 'VP', gradient: 'from-amber-500 to-orange-600' },
  { id: 'analyst', label: 'Analyste', initials: 'IA', gradient: 'from-violet-500 to-indigo-700' },
];

/**
 * Compresse et recadre n'importe quelle photo en un carré net 320x320px
 */
function compressAndResizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format image non pris en charge.'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        const minDim = Math.min(img.width, img.height);
        const startX = (img.width - minDim) / 2;
        const startY = (img.height - minDim) / 2;

        ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, size, size);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        resolve(compressedDataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function generateAvatarDataUrl(initials: string, bgHexA: string, bgHexB: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bgHexA}"/><stop offset="100%" stop-color="${bgHexB}"/></linearGradient></defs><rect width="240" height="240" rx="120" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="88">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PRESET_AVATARS_WITH_DATA = PRESET_AVATARS.map((p, idx) => {
  const colors = [
    ['#0A84FF', '#005CE6'],
    ['#6366F1', '#1D4ED8'],
    ['#10B981', '#0F766E'],
    ['#0EA5E9', '#0369A1'],
    ['#F59E0B', '#EA580C'],
    ['#8B5CF6', '#4338CA'],
  ][idx];
  return {
    ...p,
    url: generateAvatarDataUrl(p.initials, colors[0], colors[1]),
  };
});

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  onOpenSubscriptionModal,
}) => {
  const { user, isVip, isAdmin, vipStatus, isVipPurchaseEnabled, authFetch, refreshUser, openAuthModal } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState<boolean>(false);
  const [customUrlInput, setCustomUrlInput] = useState<string>('');

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || '');
      setPhone(user.phoneOrWhatsApp || '');
      setAvatarUrl(user.avatarUrl || '');
      setErrorMessage(null);
      setSavedSuccess(false);
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const looksLikeImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || '');

    if (!looksLikeImage) {
      setErrorMessage('Veuillez sélectionner un fichier image valide (JPG, PNG, WEBP, GIF).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setErrorMessage(null);
    try {
      const optimizedUrl = await compressAndResizeImage(file);
      setAvatarUrl(optimizedUrl);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setErrorMessage(
        err?.message || "Impossible de lire cette image. Essayez un fichier JPG, PNG ou WEBP."
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    const trimmed = customUrlInput.trim();
    if (!trimmed) return;

    if (!/^https?:\/\/\S+$/i.test(trimmed)) {
      setErrorMessage(
        "Un identifiant numérique ou un nom seul n'est pas pris en charge. Importez la photo depuis votre galerie ou collez un lien image direct commençant par https://."
      );
      return;
    }

    setErrorMessage(null);
    setAvatarUrl(trimmed);
    setShowUrlInput(false);
    setCustomUrlInput('');
  };

  const handleSaveProfile = async () => {
    if (!user) {
      openAuthModal();
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    const finalAvatar = avatarUrl.trim();
    const finalName = name.trim() || user.name;
    const finalPhone = phone.trim();

    try {
      const res = await authFetch('/api/user/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          name: finalName,
          phoneOrWhatsApp: finalPhone,
          avatarUrl: finalAvatar,
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.user) {
        const STORAGE_KEY = 'denjxz12_user_session';
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            const updated = {
              ...parsed,
              name: data.user.name,
              phoneOrWhatsApp: data.user.phoneOrWhatsApp,
              avatarUrl: data.user.avatarUrl,
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
        }

        await refreshUser();
        setSavedSuccess(true);
        setTimeout(() => {
          setSavedSuccess(false);
          onClose();
        }, 1200);
      } else {
        setErrorMessage(data?.error || 'Erreur lors de la mise à jour du profil.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erreur de connexion au serveur.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-slate-50 dark:bg-[#040E24] rounded-[28px] overflow-hidden shadow-2xl border border-sky-200/90 dark:border-blue-800/60 text-slate-900 dark:text-white relative max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div className="bg-white/95 dark:bg-[#061329] px-5 sm:px-6 py-4 border-b border-sky-200/80 dark:border-blue-800/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-amber-200 border border-amber-300/40 flex items-center justify-center shadow-sm">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                Mon Profil
              </h2>
              <p className="text-xs text-slate-500 dark:text-sky-200/75">
                Photo permanente &amp; informations du compte
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 dark:bg-[#081736] hover:bg-sky-100 dark:hover:bg-[#0B204A] text-slate-600 dark:text-slate-300 flex items-center justify-center transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {savedSuccess && (
            <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs font-bold flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[#0EA5E9] shrink-0" />
              <span>Votre photo et votre profil ont été enregistrés.</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Avatar Card */}
          <div className="p-4 sm:p-5 rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
              <div className="relative shrink-0">
                <div className="w-24 h-24 rounded-full overflow-hidden bg-slate-100 dark:bg-[#081736] border-2 border-amber-400 shadow-md flex items-center justify-center">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Aperçu profil"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={() => {
                        setAvatarUrl('');
                        setErrorMessage(
                          "Cette image n'a pas pu être chargée. Vérifiez que le lien pointe directement vers un fichier image public (JPG/PNG/WEBP) ou importez la photo depuis votre appareil."
                        );
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-tr from-[#0EA5E9] to-[#2563EB] text-white font-black text-3xl flex items-center justify-center">
                      {(name || user?.name || 'A').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 p-2 rounded-full bg-[#0EA5E9] hover:bg-[#38BDF8] text-white shadow-lg transition border-2 border-white dark:border-[#061329]"
                  title="Téléverser une photo"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 w-full text-center sm:text-left">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[42px] py-2.5 px-4 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white text-xs font-black transition flex items-center justify-center gap-2 shadow-md shadow-sky-900/20"
                >
                  <Upload className="w-4 h-4" />
                  <span>Changer la photo (Galerie / Caméra)</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowUrlInput(!showUrlInput)}
                    className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#081736] text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition flex items-center justify-center gap-1.5"
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Lien image</span>
                  </button>

                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#081736] text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Initiale</span>
                    </button>
                  )}
                </div>

                {showUrlInput && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={customUrlInput}
                        onChange={(e) => setCustomUrlInput(e.target.value)}
                        placeholder="https://exemple.com/ma-photo.jpg"
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-sky-200 dark:border-blue-800/60 bg-slate-50 dark:bg-[#081736] outline-hidden focus:border-amber-400"
                      />
                      <button
                        type="button"
                        onClick={handleApplyUrl}
                        className="px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold hover:bg-[#1D4ED8]"
                      >
                        OK
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-sky-200/75 leading-snug">
                  Choisissez une image depuis votre <strong>galerie / caméra</strong> (JPG, PNG, WEBP), collez un <strong>lien direct https://</strong> ou sélectionnez un badge ci-dessous. Un identifiant numérique seul ne peut pas être affiché comme photo.
                </p>
              </div>
            </div>

            {/* Avatars Prédéfinis */}
            <div className="pt-3 border-t border-slate-100 dark:border-blue-800/60">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-2.5">
                Ou choisir un badge d&apos;avatar :
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {PRESET_AVATARS_WITH_DATA.map((preset) => {
                  const isSelected = avatarUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAvatarUrl(preset.url)}
                      className={`relative rounded-2xl p-1.5 border transition flex flex-col items-center ${
                        isSelected
                          ? 'border-amber-400 bg-amber-50/70 dark:bg-[#0B204A]'
                          : 'border-sky-200/70 dark:border-blue-800/60 hover:border-amber-400/60'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 truncate w-full text-center mt-1">
                        {preset.label}
                      </span>
                      {isSelected && (
                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#0EA5E9] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Informations personnelles Card */}
          <div className="p-4 sm:p-5 rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 space-y-4 shadow-xs">
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Nom complet ou pseudo
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Votre nom..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Numéro WhatsApp
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+225 0500000000"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400 font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={user?.email || 'Non connecté'}
                  disabled
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#081736]/60 border border-sky-200/60 dark:border-blue-800/40 text-xs font-mono text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Statut VIP & Abonnement */}
          {user && (
            <div className="p-4 rounded-[22px] bg-white/95 dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div>
                <span className="text-[11px] uppercase font-bold text-slate-400 block">
                  Statut d&apos;accès VIP
                </span>
                <span className="text-sm font-black text-[#0284C7] dark:text-amber-300 mt-0.5 block">
                  {vipStatus.statusLabel}
                  {vipStatus.expiresAt ? ` · Exp. ${formatVipDate(vipStatus.expiresAt)}` : ''}
                </span>
              </div>

              {onOpenSubscriptionModal && (isVip || isAdmin || isVipPurchaseEnabled) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscriptionModal();
                  }}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] border border-amber-300/40 text-white text-xs font-black transition flex items-center gap-1.5 shadow-md"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                  <span>{isVip || isAdmin ? 'Mon Pass VIP' : 'Devenir VIP'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white/95 dark:bg-[#061329] border-t border-sky-200/80 dark:border-blue-800/60 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-full bg-slate-100 dark:bg-[#081736] text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-sky-100 dark:hover:bg-[#0B204A] transition"
          >
            Fermer
          </button>

          <button
            type="button"
            onClick={handleSaveProfile}
            disabled={isSaving}
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white text-xs font-black transition flex items-center gap-2 shadow-lg shadow-sky-900/20 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Enregistrement...' : 'Enregistrer'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

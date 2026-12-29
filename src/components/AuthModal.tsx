import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, Mail, Lock, User, Phone, CheckCircle2, ShieldCheck, Zap, AlertCircle } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const { isAuthModalOpen, closeAuthModal, login, register, loginWithGoogle } = useAuth();
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (isRegisterMode) {
        if (!email || !password || !name) {
          setError('Veuillez remplir tous les champs obligatoires.');
          setIsSubmitting(false);
          return;
        }
        const res = await register(email, password, name, phone);
        if (!res.success) {
          setError(res.error || 'Erreur lors de la création du compte.');
        }
      } else {
        if (!email || !password) {
          setError('Veuillez renseigner votre email et mot de passe.');
          setIsSubmitting(false);
          return;
        }
        const res = await login(email, password);
        if (!res.success) {
          setError(res.error || 'Identifiants invalides.');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Veuillez renseigner votre adresse e-mail Google dans le champ ci-dessus.');
      return;
    }
    setIsSubmitting(true);
    try {
      const promptEmail = email.trim();
      const promptName = name.trim() || email.split('@')[0];
      const res = await loginWithGoogle(
        promptEmail,
        promptName
      );
      if (!res.success) {
        setError(res.error || 'Erreur connexion Google.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white/95 dark:bg-[#061329] rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-sky-200/80 dark:border-blue-800/60 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-blue-800/60">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] border border-amber-300/40 text-white flex items-center justify-center shadow-md shadow-sky-900/25">
              <Zap className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-900 dark:text-white">
                {isRegisterMode ? 'Créer un Compte DENJXZ12' : 'Connexion à votre Compte'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-sky-200/70">
                Accès aux matchs &amp; à votre espace personnel
              </p>
            </div>
          </div>

          <button
            onClick={closeAuthModal}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#0B204A] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Bouton Connexion Google */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSubmitting}
          className="w-full py-2.5 px-4 rounded-xl border border-sky-200/80 dark:border-blue-800/60 bg-white dark:bg-[#081736] hover:bg-sky-50/70 dark:hover:bg-[#0B204A] transition flex items-center justify-center gap-3 text-xs font-extrabold text-slate-700 dark:text-slate-200 shadow-xs"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continuer avec mon compte Google</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-200 dark:bg-blue-800/60"></div>
          <span className="text-[10px] text-slate-400 font-bold uppercase">Ou avec E-mail</span>
          <div className="flex-1 h-px bg-slate-200 dark:bg-blue-800/60"></div>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isRegisterMode && (
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Nom complet *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Jean Dupont"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
              Adresse E-mail *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="votre.email@exemple.com"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
              Mot de passe *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400"
              />
            </div>
          </div>

          {isRegisterMode && (
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Numéro WhatsApp (optionnel)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex: +225 07 00 00 00 00"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#081736] border border-sky-200/80 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white outline-hidden focus:border-amber-400"
                />
              </div>
              <p className="mt-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Bonus d&apos;inscription : 1 pronostic gratuit unique (cote réelle 1.20 – 1.42, sans garantie de gain).
              </p>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] border border-amber-300/40 text-white font-extrabold text-xs shadow-md shadow-sky-900/25 transition disabled:opacity-50"
          >
            {isSubmitting
              ? 'Traitement en cours...'
              : isRegisterMode
              ? 'Créer mon compte gratuitement'
              : 'Se connecter'}
          </button>
        </form>

        {/* Toggle Mode */}
        <div className="text-center pt-1 border-t border-slate-100 dark:border-blue-800/60">
          <button
            type="button"
            onClick={() => {
              setIsRegisterMode(!isRegisterMode);
              setError(null);
            }}
            className="text-xs font-bold text-[#0284C7] dark:text-amber-300 hover:underline"
          >
            {isRegisterMode
              ? 'Vous avez déjà un compte ? Se connecter'
              : 'Pas encore de compte ? S\'inscrire ici'}
          </button>
        </div>
      </div>
    </div>
  );
};

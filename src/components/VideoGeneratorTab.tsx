import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Video,
  Sparkles,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Play,
  Download,
  Share2,
  Send,
  Volume2,
  Search,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Clapperboard,
  Copy,
  Check,
  XCircle,
  Lock,
} from 'lucide-react';
import {
  MatchData,
  VideoAiAnalysisResult,
  VideoAiSelectedMatchInput,
  VideoAiVoiceOption,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { OPENING_LOGO_SRC } from './OpeningSplashScreen';
import {
  GeneratedVideoArtifact,
  renderPredictionVideo9x16,
} from '../utils/videoGenerator9x16';

interface VideoGeneratorTabProps {
  matches: MatchData[];
}

const VOICE_OPTIONS: Array<{ id: VideoAiVoiceOption; label: string; desc: string }> = [
  { id: 'Charon', label: 'Charon (Studio Pro)', desc: 'Voix grave, posée et journalistique' },
  { id: 'Fenrir', label: 'Fenrir (Énergique)', desc: 'Rythme dynamique spécial grands matchs' },
  { id: 'Kore', label: 'Kore (Claire & Féminine)', desc: 'Élocution fluide et cristalline' },
  { id: 'Puck', label: 'Puck (Dynamique)', desc: 'Ton vif adapté TikTok & Reels' },
  { id: 'Zephyr', label: 'Zephyr (Douce)', desc: 'Narration naturelle et fluide' },
];

interface UiAiErrorState {
  title: string;
  message: string;
  retryable: boolean;
  failedStep: 'analyze' | 'video' | null;
}

function formatFriendlyAiError(rawMsg: unknown, statusCode?: number): string {
  const msg = String(rawMsg || '').trim();
  const lower = msg.toLowerCase();
  if (
    statusCode === 503 ||
    lower.includes('"code":503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return "Le serveur d’analyse IA est momentanément saturé par une forte demande. Vos matchs sélectionnés sont conservés : cliquez sur « Réessayer » dans quelques secondes.";
  }
  if (statusCode === 429 || lower.includes('"code":429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return "Limite temporaire de requêtes IA atteinte (429). Vos matchs restent sélectionnés : patientez un instant puis cliquez sur « Réessayer ».";
  }
  if (statusCode === 502 || statusCode === 504 || lower.includes('timeout') || lower.includes('bad gateway') || lower.includes('failed to fetch')) {
    return "Le serveur IA met plus de temps que prévu à répondre ou est temporairement inaccessible. Vos matchs sont conservés : cliquez sur « Réessayer ».";
  }
  if (!msg || msg.startsWith('{') || msg.startsWith('<')) {
    return "Le service d’analyse IA est momentanément indisponible. Vos matchs sélectionnés sont conservés : cliquez sur « Réessayer ».";
  }
  return msg;
}

const STORAGE_SELECTED_IDS_KEY = 'denjxz12_video_ai_selected_ids_v1';
const STORAGE_CUSTOM_MATCHES_KEY = 'denjxz12_video_ai_custom_matches_v1';

export const VideoGeneratorTab: React.FC<VideoGeneratorTabProps> = ({ matches }) => {
  const { authFetch, isAdmin } = useAuth();

  // Catalogue de matchs disponibles (aucun match sélectionné automatiquement !)
  const [catalogMatches, setCatalogMatches] = useState<VideoAiSelectedMatchInput[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(false);
  const [customMatches, setCustomMatches] = useState<VideoAiSelectedMatchInput[]>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_CUSTOM_MATCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_SELECTED_IDS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch {
      return [];
    }
  });
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Formulaire ajout manuel d'un match
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customTeam1, setCustomTeam1] = useState<string>('');
  const [customTeam2, setCustomTeam2] = useState<string>('');
  const [customLeague, setCustomLeague] = useState<string>('Ligue des Champions');
  const [customTime, setCustomTime] = useState<string>('20:00');
  const [customOdd1, setCustomOdd1] = useState<string>('2.05');
  const [customOddX, setCustomOddX] = useState<string>('3.40');
  const [customOdd2, setCustomOdd2] = useState<string>('3.50');

  // Étape 2 : Analyse IA
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<VideoAiAnalysisResult | null>(null);
  const [editableScript, setEditableScript] = useState<string>('');
  const [voiceName, setVoiceName] = useState<VideoAiVoiceOption>('Charon');
  const [includeAmbientBed, setIncludeAmbientBed] = useState<boolean>(true);
  const [uiError, setUiError] = useState<UiAiErrorState | null>(null);

  // Étape 3 : Synthèse vocale + Rendu vidéo 9:16
  const [isGeneratingVideo, setIsGeneratingVideo] = useState<boolean>(false);
  const [renderProgress, setRenderProgress] = useState<number>(0);
  const [renderStage, setRenderStage] = useState<string>('');
  const [voiceoverAudioUrl, setVoiceoverAudioUrl] = useState<string | null>(null);
  const [videoArtifact, setVideoArtifact] = useState<GeneratedVideoArtifact | null>(null);
  const [previewVerifiedDurationSec, setPreviewVerifiedDurationSec] = useState<number | null>(null);

  // Étape 4 : Partage & Publication manuelle validée uniquement
  const [copiedCaption, setCopiedCaption] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [confirmTelegramOpen, setConfirmTelegramOpen] = useState<boolean>(false);
  const [isPublishingTelegram, setIsPublishingTelegram] = useState<boolean>(false);
  const [telegramResult, setTelegramResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const analysisInFlightRef = useRef<boolean>(false);
  const videoInFlightRef = useRef<boolean>(false);

  // Conserver les matchs sélectionnés localement même en cas d'erreur temporaire
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_SELECTED_IDS_KEY, JSON.stringify(selectedMatchIds));
    } catch {
      // ignore
    }
  }, [selectedMatchIds]);

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_CUSTOM_MATCHES_KEY, JSON.stringify(customMatches));
    } catch {
      // ignore
    }
  }, [customMatches]);

  // Nettoyer l'URL objet vidéo à la destruction / régénération
  useEffect(() => {
    return () => {
      if (videoArtifact?.url) {
        URL.revokeObjectURL(videoArtifact.url);
      }
    };
  }, [videoArtifact]);

  // Charger le catalogue de matchs disponibles uniquement si Administrateur
  const loadCatalog = async () => {
    if (!isAdmin) return;
    setIsLoadingCatalog(true);
    try {
      const res = await authFetch('/api/video-ai/catalog');
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.matches)) {
        setCatalogMatches(data.matches);
      }
    } catch {
      // Silencieux : les matchs déjà chargés via props restent disponibles
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadCatalog();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // Fusionner matchs props + catalogue serveur + matchs personnalisés (0 sélection par défaut)
  const allAvailableMatches = useMemo(() => {
    const map = new Map<string, VideoAiSelectedMatchInput>();
    for (const m of customMatches) {
      map.set(m.id, m);
    }
    for (const m of matches) {
      if (m.status === 'FINISHED') continue;
      map.set(m.id, {
        id: m.id,
        team1: m.team1,
        team2: m.team2,
        league: m.league || 'Compétition Officielle',
        startTime: m.startTime || '20:00',
        startDate: m.startDate,
        team1Logo: m.team1Logo,
        team2Logo: m.team2Logo,
        odds: m.odds
          ? {
              v1: m.odds.v1,
              vx: m.odds.vx,
              v2: m.odds.v2,
              overTotal: m.odds.overTotal,
            }
          : undefined,
      });
    }
    for (const cm of catalogMatches) {
      if (!map.has(cm.id)) {
        map.set(cm.id, cm);
      }
    }
    return Array.from(map.values());
  }, [customMatches, matches, catalogMatches]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allAvailableMatches;
    return allAvailableMatches.filter(
      (m) =>
        m.team1.toLowerCase().includes(q) ||
        m.team2.toLowerCase().includes(q) ||
        m.league.toLowerCase().includes(q)
    );
  }, [allAvailableMatches, searchQuery]);

  const selectedMatches = useMemo(
    () => allAvailableMatches.filter((m) => selectedMatchIds.includes(m.id)),
    [allAvailableMatches, selectedMatchIds]
  );

  const toggleMatchSelection = (id: string) => {
    setUiError(null);
    setSelectedMatchIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 5) {
        setUiError({
          title: 'Limite atteinte',
          message: 'Maximum 5 matchs par vidéo (format 20 à 30 secondes).',
          retryable: false,
          failedStep: null,
        });
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleAddCustomMatch = (e: React.FormEvent) => {
    e.preventDefault();
    const t1 = customTeam1.trim();
    const t2 = customTeam2.trim();
    if (!t1 || !t2 || t1.toLowerCase() === t2.toLowerCase()) {
      setUiError({
        title: 'Saisie incomplète',
        message: 'Veuillez saisir deux équipes distinctes et valides.',
        retryable: false,
        failedStep: null,
      });
      return;
    }
    const newMatch: VideoAiSelectedMatchInput = {
      id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      team1: t1,
      team2: t2,
      league: customLeague.trim() || 'Match Sélectionné',
      startTime: customTime.trim() || '20:00',
      odds: {
        v1: Number(customOdd1) > 1 ? Number(customOdd1) : undefined,
        vx: Number(customOddX) > 1 ? Number(customOddX) : undefined,
        v2: Number(customOdd2) > 1 ? Number(customOdd2) : undefined,
      },
      isCustom: true,
    };
    setCustomMatches((prev) => [newMatch, ...prev]);
    setSelectedMatchIds((prev) => (prev.length < 5 ? [...prev, newMatch.id] : prev));
    setCustomTeam1('');
    setCustomTeam2('');
    setShowCustomForm(false);
    setUiError(null);
  };

  // Lancement MANUEL de l'analyse IA sur les matchs choisis par l'utilisateur
  const handleRunManualAnalysis = async () => {
    if (analysisInFlightRef.current || videoInFlightRef.current) return;
    if (selectedMatches.length === 0) {
      setUiError({
        title: 'Sélection requise',
        message: 'Sélectionnez manuellement au moins 1 match avant de lancer l’analyse IA.',
        retryable: false,
        failedStep: null,
      });
      return;
    }

    analysisInFlightRef.current = true;
    setUiError(null);
    setShareFeedback(null);
    setTelegramResult(null);
    setConfirmTelegramOpen(false);
    setIsAnalyzing(true);
    setVideoArtifact(null);
    setPreviewVerifiedDurationSec(null);
    setVoiceoverAudioUrl(null);

    try {
      const res = await authFetch('/api/video-ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedMatches }),
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!res.ok || !data?.success || !data?.analysis) {
        const friendly = formatFriendlyAiError(data?.error, res.status);
        setUiError({
          title:
            res.status === 503 || res.status === 429 || res.status === 504 || res.status === 502
              ? 'Service IA momentanément indisponible'
              : 'Analyse IA impossible pour le moment',
          message: friendly,
          retryable: data?.retryable !== false,
          failedStep: 'analyze',
        });
        return;
      }
      setAnalysis(data.analysis);
      setEditableScript(data.analysis.voiceoverScript);
    } catch (err: any) {
      setUiError({
        title: 'Connexion au serveur IA interrompue',
        message: formatFriendlyAiError(err?.message, 503),
        retryable: true,
        failedStep: 'analyze',
      });
    } finally {
      analysisInFlightRef.current = false;
      setIsAnalyzing(false);
    }
  };

  // Génération automatique de la voix off française + vidéo 9:16 (20-30s)
  const handleGenerateVideo = async () => {
    if (!analysis || videoInFlightRef.current || analysisInFlightRef.current) return;
    const scriptText = editableScript.trim() || analysis.voiceoverScript;
    if (!scriptText) {
      setUiError({
        title: 'Script requis',
        message: 'Le script de voix off est vide.',
        retryable: false,
        failedStep: null,
      });
      return;
    }

    videoInFlightRef.current = true;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setUiError(null);
    setShareFeedback(null);
    setTelegramResult(null);
    setConfirmTelegramOpen(false);
    setVideoArtifact(null);
    setPreviewVerifiedDurationSec(null);
    setIsGeneratingVideo(true);
    setRenderProgress(2);
    setRenderStage('Synthèse de la voix off française par l’IA...');

    try {
      const ttsRes = await authFetch('/api/video-ai/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptText, voiceName }),
        signal: controller.signal,
      });
      let ttsData: any = null;
      try {
        ttsData = await ttsRes.json();
      } catch {
        ttsData = null;
      }

      if (!ttsRes.ok || !ttsData?.success || !ttsData?.voiceover?.audioBase64) {
        const friendly = formatFriendlyAiError(ttsData?.error, ttsRes.status);
        setUiError({
          title: 'Synthèse vocale IA momentanément indisponible',
          message: friendly,
          retryable: ttsData?.retryable !== false,
          failedStep: 'video',
        });
        return;
      }

      const audioBase64: string = ttsData.voiceover.audioBase64;
      const audioMimeType: string = ttsData.voiceover.mimeType || 'audio/wav';
      setVoiceoverAudioUrl(`data:${audioMimeType};base64,${audioBase64}`);

      const updatedAnalysis: VideoAiAnalysisResult = {
        ...analysis,
        voiceoverScript: scriptText,
      };

      const artifact = await renderPredictionVideo9x16({
        analysis: updatedAnalysis,
        audioBase64,
        audioMimeType,
        authFetch,
        previewCanvas: liveCanvasRef.current,
        includeAmbientBed,
        signal: controller.signal,
        onProgress: (pct, label) => {
          setRenderProgress(pct);
          setRenderStage(label);
        },
      });

      setVideoArtifact(artifact);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setRenderStage('Génération annulée.');
      } else {
        setUiError({
          title: 'Erreur lors de la création vidéo',
          message: formatFriendlyAiError(err?.message, 502),
          retryable: true,
          failedStep: 'video',
        });
      }
    } finally {
      videoInFlightRef.current = false;
      setIsGeneratingVideo(false);
    }
  };

  const isReadyForVerifiedDownload = Boolean(
    !isGeneratingVideo &&
    videoArtifact &&
    videoArtifact.verified27s &&
    videoArtifact.durationSec >= 26.65 &&
    videoArtifact.durationSec <= 27.35 &&
    previewVerifiedDurationSec !== null &&
    previewVerifiedDurationSec >= 26.5 &&
    previewVerifiedDurationSec <= 27.5
  );

  const handleDownloadVideo = () => {
    if (!isReadyForVerifiedDownload || !videoArtifact || !analysis) {
      setUiError({
        title: 'Vérification en cours',
        message: 'Attendez la fin complète du rendu et de la vérification des 27 secondes avant de télécharger.',
        retryable: false,
        failedStep: null,
      });
      return;
    }
    const link = document.createElement('a');
    link.href = videoArtifact.url;
    link.download = `denjxz12-bet-pronostic-27s-${analysis.analysisId}.${videoArtifact.fileExtension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShareFeedback(
      `Vidéo MP4 complète téléchargée (${previewVerifiedDurationSec}s · ${videoArtifact.frameCount} images · 9:16).`
    );
  };

  const handleCopyCaption = async () => {
    if (!analysis) return;
    try {
      await navigator.clipboard.writeText(analysis.telegramCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2500);
    } catch {
      setShareFeedback('Copie manuelle requise par le navigateur.');
    }
  };

  const handleNativeShareVideo = async (targetPlatform: 'TikTok' | 'Facebook' | 'WhatsApp' | 'Telegram') => {
    if (!isReadyForVerifiedDownload || !videoArtifact || !analysis) {
      setUiError({
        title: 'Vidéo non vérifiée',
        message: 'La vidéo complète de 27 secondes doit être vérifiée avant le partage.',
        retryable: false,
        failedStep: null,
      });
      return;
    }
    setShareFeedback(null);

    const file = new File(
      [videoArtifact.blob],
      `denjxz12-pronostic-27s-9x16.${videoArtifact.fileExtension}`,
      { type: videoArtifact.mimeType || 'video/mp4' }
    );

    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };

    if (typeof nav.share === 'function') {
      try {
        if (!nav.canShare || nav.canShare({ files: [file] })) {
          await nav.share({
            files: [file],
            title: analysis.title,
            text: analysis.telegramCaption,
          });
          setShareFeedback(`Menu de partage ouvert pour ${targetPlatform}.`);
          return;
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    // Fallback propre : téléchargement du MP4 final + copie légende pour publication manuelle
    handleDownloadVideo();
    try {
      await navigator.clipboard.writeText(analysis.telegramCaption);
    } catch {
      // ignore
    }
    setShareFeedback(
      `Vidéo MP4 27s téléchargée et texte copié ! Ouvrez ${targetPlatform} pour publier votre vidéo 9:16.`
    );
  };

  const handleConfirmPublishTelegram = async () => {
    if (!isReadyForVerifiedDownload || !videoArtifact || !analysis) return;
    setIsPublishingTelegram(true);
    setTelegramResult(null);
    try {
      const res = await authFetch('/api/video-ai/publish-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmedByUser: true,
          exportId: videoArtifact.exportId,
          mimeType: videoArtifact.mimeType,
          caption: analysis.telegramCaption,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Échec de l’envoi sur Telegram.');
      }
      setTelegramResult({
        ok: true,
        msg: `Vidéo complète (27s) publiée avec votre validation sur ${data.chatId || 'Telegram'} !`,
      });
      setConfirmTelegramOpen(false);
    } catch (err: any) {
      setTelegramResult({
        ok: false,
        msg: err?.message || 'Erreur lors de la publication Telegram.',
      });
    } finally {
      setIsPublishingTelegram(false);
    }
  };

  const scriptWordCount = editableScript.trim()
    ? editableScript.trim().split(/\s+/).length
    : 0;

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="rounded-3xl bg-white dark:bg-[#061329] border border-amber-400/50 p-6 sm:p-8 text-center space-y-3 shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/50 text-amber-500 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            Studio Vidéo IA réservé à l’administrateur
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-200/80">
            Cette fonctionnalité de création et d’exportation de vidéos IA est dédiée exclusivement au compte administrateur DENJXZ12 BET.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* EN-TÊTE STUDIO VIDÉO IA */}
      <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#020817] via-[#061329] to-[#0B204A] border border-amber-400/50 p-5 sm:p-6 text-white shadow-[0_14px_38px_rgba(14,165,233,0.22)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <img
              src={OPENING_LOGO_SRC}
              alt="DENJXZ12 BET"
              className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400/70 shadow-lg shrink-0"
            />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 text-amber-300 text-[10.5px] font-black tracking-wider uppercase">
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Studio Vidéo IA · Exclusif Administrateur</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Générateur Vidéo Pronostics <span className="text-amber-400">27s · 9:16</span>
              </h1>
              <p className="text-xs sm:text-sm text-sky-100/85 max-w-2xl">
                Sélectionnez vous-même vos matchs, lancez l’analyse IA 1/X/2 &amp; Score Exact, puis générez une vidéo verticale 9:16 animée avec voix off française et logo DENJXZ12 BET.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-300 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Accès Admin · Zéro auto-sélection</span>
            </span>
            <span className="text-[11px] text-amber-200/80 font-medium">
              TikTok · Reels · WhatsApp · Telegram
            </span>
          </div>
        </div>
      </section>

      {uiError && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/75 border border-rose-300 dark:border-rose-700/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-rose-900 dark:text-rose-100 shadow-sm">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div className="space-y-1 min-w-0">
              <div className="text-xs sm:text-sm font-black">
                {uiError.title}
              </div>
              <p className="text-xs font-medium text-rose-800 dark:text-rose-200 leading-relaxed">
                {uiError.message}
              </p>
              {selectedMatches.length > 0 && uiError.failedStep && (
                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  ✓ Vos {selectedMatches.length} match{selectedMatches.length > 1 ? 's' : ''} sélectionné{selectedMatches.length > 1 ? 's' : ''} sont conservés.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {uiError.retryable && uiError.failedStep && (
              <button
                type="button"
                disabled={isAnalyzing || isGeneratingVideo}
                onClick={() => {
                  if (uiError.failedStep === 'analyze') {
                    void handleRunManualAnalysis();
                  } else if (uiError.failedStep === 'video') {
                    void handleGenerateVideo();
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-sm transition active:scale-95"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing || isGeneratingVideo ? 'animate-spin' : ''}`} />
                <span>Réessayer</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Fermer l’alerte"
              onClick={() => setUiError(null)}
              className="min-h-[36px] min-w-[36px] rounded-lg text-rose-600 dark:text-rose-300 hover:bg-rose-200/50 dark:hover:bg-rose-900/50 font-black flex items-center justify-center"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ÉTAPE 1 : SÉLECTION MANUELLE DES MATCHS                  */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-200/80 dark:border-blue-800/60 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white font-black text-xs flex items-center justify-center">
                1
              </span>
              <h2 className="font-black text-base text-slate-900 dark:text-white">
                Choisissez manuellement vos matchs ({selectedMatches.length}/5)
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-sky-200/75 mt-0.5">
              Aucun match n’est pré-coché ni ajouté automatiquement. Cochez 1 à 5 affiches ou ajoutez un match personnalisé.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-300/70 dark:border-amber-400/40 text-amber-900 dark:text-amber-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter un match</span>
            </button>
            <button
              type="button"
              onClick={loadCatalog}
              disabled={isLoadingCatalog}
              className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-[#081736] hover:bg-sky-100 border border-sky-200 dark:border-blue-800/60 text-blue-700 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCatalog ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Formulaire d'ajout manuel personnalisé */}
        {showCustomForm && (
          <form
            onSubmit={handleAddCustomMatch}
            className="rounded-2xl bg-slate-50 dark:bg-[#040E24] border border-amber-300/50 dark:border-amber-500/35 p-4 space-y-3"
          >
            <div className="text-xs font-black text-slate-800 dark:text-amber-300 uppercase tracking-wide">
              Ajouter une rencontre personnalisée
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                placeholder="Équipe Domicile (ex: Real Madrid)"
                value={customTeam1}
                onChange={(e) => setCustomTeam1(e.target.value)}
                required
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Équipe Extérieur (ex: Bayern Munich)"
                value={customTeam2}
                onChange={(e) => setCustomTeam2(e.target.value)}
                required
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Compétition"
                value={customLeague}
                onChange={(e) => setCustomLeague(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Heure (ex: 20:00)"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-sky-200/80">
                <span>Cotes 1 / X / 2 (optionnel) :</span>
                <input
                  type="number"
                  step="0.01"
                  min="1.01"
                  value={customOdd1}
                  onChange={(e) => setCustomOdd1(e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-center"
                />
                <input
                  type="number"
                  step="0.01"
                  min="1.01"
                  value={customOddX}
                  onChange={(e) => setCustomOddX(e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-center"
                />
                <input
                  type="number"
                  step="0.01"
                  min="1.01"
                  value={customOdd2}
                  onChange={(e) => setCustomOdd2(e.target.value)}
                  className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-center"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] text-white text-xs font-black transition"
              >
                Ajouter à ma liste
              </button>
            </div>
          </form>
        )}

        {/* Barre de recherche & compteur sélectionnés */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher une équipe ou compétition..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-blue-800/70 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>

          {selectedMatches.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedMatchIds([])}
              className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Tout décocher</span>
            </button>
          )}
        </div>

        {/* Grille des matchs disponibles à cocher manuellement */}
        {filteredMatches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-blue-800/60 p-6 text-center text-xs text-slate-500 dark:text-sky-200/75 space-y-2">
            <p className="font-bold">Aucun match affiché pour cette recherche.</p>
            <p>Utilisez le bouton « Ajouter un match » ci-dessus pour saisir n’importe quelle rencontre manuellement.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {filteredMatches.map((m) => {
              const checked = selectedMatchIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleMatchSelection(m.id)}
                  className={`p-3 rounded-2xl border text-left transition flex items-start justify-between gap-2.5 ${
                    checked
                      ? 'bg-sky-50 dark:bg-[#0B204A] border-[#0EA5E9] dark:border-amber-400 shadow-xs'
                      : 'bg-slate-50/70 dark:bg-[#040E24] border-slate-200 dark:border-blue-900/60 hover:border-sky-400/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 dark:text-sky-300/80 uppercase truncate">
                      <span className="truncate">{m.league}</span>
                      <span>•</span>
                      <span className="font-mono">{m.startTime || '20:00'}</span>
                    </div>
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {m.team1} <span className="text-amber-500">vs</span> {m.team2}
                    </div>
                    {m.odds?.v1 && (
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-sky-200/75">
                        1: {m.odds.v1} · X: {m.odds.vx || '-'} · 2: {m.odds.v2 || '-'}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 mt-0.5">
                    {checked ? (
                      <CheckSquare className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400 dark:text-sky-700" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Récapitulatif de sélection manuelle + Bouton Lancer Analyse */}
        <div className="pt-2 border-t border-slate-100 dark:border-blue-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {selectedMatches.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-sky-200/70 italic">
                Aucune rencontre sélectionnée pour le moment.
              </span>
            ) : (
              selectedMatches.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-500/10 dark:bg-amber-400/15 border border-sky-500/25 dark:border-amber-400/40 text-[11px] font-extrabold text-blue-700 dark:text-amber-300"
                >
                  <span>
                    {m.team1} vs {m.team2}
                  </span>
                  <button
                    type="button"
                    aria-label={`Retirer ${m.team1} vs ${m.team2}`}
                    onClick={() => toggleMatchSelection(m.id)}
                    className="hover:text-rose-500"
                  >
                    ✕
                  </button>
                </span>
              ))
            )}
          </div>

          <button
            type="button"
            disabled={selectedMatches.length === 0 || isAnalyzing || isGeneratingVideo}
            onClick={handleRunManualAnalysis}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] disabled:opacity-45 text-white text-xs sm:text-sm font-black shadow-lg shadow-blue-900/25 inline-flex items-center justify-center gap-2 transition active:scale-95 shrink-0 denjxz-btn-luminous"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Analyse IA en cours...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>
                  Lancer l’analyse IA ({selectedMatches.length} match{selectedMatches.length > 1 ? 's' : ''})
                </span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* ======================================================== */}
      {/* ÉTAPE 2 : RÉSULTAT ANALYSE IA & SCRIPT VOIX OFF          */}
      {/* ======================================================== */}
      {analysis && (
        <section className="rounded-3xl bg-white dark:bg-[#061329] border border-amber-300/60 dark:border-amber-500/35 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
                2
              </span>
              <div>
                <h2 className="font-black text-base text-slate-900 dark:text-white">
                  {analysis.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-sky-200/75">
                  {analysis.subtitle}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {analysis.modelUsed && (
                <span className="px-2.5 py-1 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 text-[11px] font-black">
                  {analysis.fallbackUsed ? `Secours IA : ${analysis.modelUsed}` : `IA : ${analysis.modelUsed}`}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-xl bg-sky-100 dark:bg-[#081736] text-blue-700 dark:text-sky-300 text-[11px] font-black">
                Thème vidéo : {analysis.accentTheme.replace('_', ' ')}
              </span>
            </div>
          </div>

          {/* Cartes d'analyse par match */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analysis.matches.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-blue-800/60 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase text-blue-700 dark:text-sky-300 truncate">
                    {m.league} · {m.startTime}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 text-[10px] font-black">
                    {m.highlightTag}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-black text-slate-900 dark:text-white">
                    {m.team1} vs {m.team2}
                  </div>
                  <div className="px-2.5 py-1 rounded-xl bg-[#0B204A] border border-amber-400/40 text-amber-300 font-mono font-black text-xs shrink-0">
                    Score Exact : {m.exactScoreFT}
                  </div>
                </div>

                {/* Barres 1 / X / 2 */}
                <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-mono font-bold">
                  <div className="p-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-blue-800 dark:text-sky-300">
                    1 : {m.prob1}%
                  </div>
                  <div className="p-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                    X : {m.probX}%
                  </div>
                  <div className="p-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-800 dark:text-indigo-300">
                    2 : {m.prob2}%
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-extrabold text-blue-700 dark:text-amber-300">
                    ★ {m.primaryPick}
                  </span>
                  <span className="text-slate-500 dark:text-sky-200/75 font-semibold">
                    xG {m.expectedGoalsT1}–{m.expectedGoalsT2} · +2.5 : {m.over25Prob}% · Confiance {m.confidence}%
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Personnalisation Voix Off Française & Paramètres Vidéo */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-blue-800/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-amber-500" />
                <span>Script de la voix off française (modifiable)</span>
              </label>
              <span className="text-[11px] font-mono font-bold text-sky-700 dark:text-sky-300">
                {scriptWordCount} mots (~{Math.min(30, Math.max(20, Math.round(scriptWordCount * 0.42 + 2)))}s)
              </span>
            </div>

            <textarea
              rows={3}
              value={editableScript}
              onChange={(e) => setEditableScript(e.target.value)}
              className="w-full rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 p-3 text-xs font-medium text-slate-900 dark:text-white leading-relaxed"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-sky-200/80">
                  Voix française du présentateur IA
                </label>
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value as VideoAiVoiceOption)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#081736] border border-slate-200 dark:border-blue-800/60 text-xs font-bold text-slate-900 dark:text-white"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} — {v.desc}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-sky-100 cursor-pointer pt-3 sm:pt-4">
                <input
                  type="checkbox"
                  checked={includeAmbientBed}
                  onChange={(e) => setIncludeAmbientBed(e.target.checked)}
                  className="w-4 h-4 accent-[#0EA5E9]"
                />
                <span>Ajouter ambiance musicale studio douce sous la voix</span>
              </label>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-end gap-2">
              {isGeneratingVideo && (
                <button
                  type="button"
                  onClick={() => abortControllerRef.current?.abort()}
                  className="px-4 py-2.5 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Annuler</span>
                </button>
              )}
              <button
                type="button"
                disabled={isGeneratingVideo}
                onClick={handleGenerateVideo}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-lg shadow-blue-950/30 border border-amber-300/45 inline-flex items-center gap-2 transition active:scale-95 denjxz-btn-luminous"
              >
                {isGeneratingVideo ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-300" />
                    <span>Export MP4 27s en cours ({renderProgress}%)</span>
                  </>
                ) : (
                  <>
                    <Video className="w-4 h-4 text-amber-300" />
                    <span>Générer le MP4 complet (27s)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* ÉTAPE 3 & 4 : RENDU EN DIRECT / APERÇU / EXPORT / PARTAGE */}
      {/* ======================================================== */}
      {(isGeneratingVideo || videoArtifact) && (
        <section className="rounded-3xl bg-white dark:bg-[#061329] border border-sky-300/60 dark:border-blue-800/60 shadow-md p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white font-black text-xs flex items-center justify-center">
                3
              </span>
              <h2 className="font-black text-base text-slate-900 dark:text-white">
                {isGeneratingVideo ? 'Production vidéo IA en cours...' : 'Prévisualisation, Téléchargement & Partage'}
              </h2>
            </div>

            {videoArtifact && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-blue-700 dark:text-sky-300">
                  MP4 9:16 ({videoArtifact.width}×{videoArtifact.height})
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  {previewVerifiedDurationSec ?? videoArtifact.durationSec}s / 27s vérifié
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {videoArtifact.frameCount} images · {(videoArtifact.blob.size / (1024 * 1024)).toFixed(2)} Mo
                </span>
              </div>
            )}
          </div>

          {isGeneratingVideo && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-sky-100">
                <span>{renderStage}</span>
                <span className="font-mono text-amber-500">{renderProgress}%</span>
              </div>
              <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-[#040E24] overflow-hidden border border-sky-500/30">
                <div
                  className="h-full bg-gradient-to-r from-[#0EA5E9] via-[#38BDF8] to-amber-400 transition-all duration-150"
                  style={{ width: `${renderProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
            {/* Lecteur / Canvas 9:16 centré */}
            <div className="mx-auto w-full max-w-[320px]">
              <div className="relative aspect-[9/16] w-full rounded-[26px] overflow-hidden bg-black border-2 border-amber-400/60 shadow-[0_14px_40px_rgba(0,0,0,0.45)]">
                <canvas
                  ref={liveCanvasRef}
                  className={`w-full h-full object-contain ${videoArtifact ? 'hidden' : 'block'}`}
                />
                {videoArtifact && (
                  <video
                    src={videoArtifact.url}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(e) => {
                      const d = Number(e.currentTarget.duration || 0);
                      if (Number.isFinite(d) && d >= 26.5 && d <= 27.5) {
                        setPreviewVerifiedDurationSec(Number(d.toFixed(2)));
                      } else {
                        setPreviewVerifiedDurationSec(null);
                        setUiError({
                          title: 'Vérification vidéo',
                          message: `Durée anormale détectée dans le lecteur (${d.toFixed(2)}s au lieu de 27.00s). Téléchargement bloqué par sécurité.`,
                          retryable: true,
                          failedStep: 'video',
                        });
                      }
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                )}
              </div>
            </div>

            {/* Panneau d'actions manuelles après prévisualisation */}
            <div className="space-y-4">
              {voiceoverAudioUrl && (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-blue-800/60 p-3.5 space-y-2">
                  <div className="text-xs font-black text-slate-800 dark:text-sky-200 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-amber-500" />
                    <span>Piste Voix Off Française ({voiceName})</span>
                  </div>
                  <audio src={voiceoverAudioUrl} controls className="w-full h-9" />
                </div>
              )}

              {videoArtifact && (
                <>
                  {!isReadyForVerifiedDownload ? (
                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 dark:border-amber-700/60 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                      <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 animate-spin" />
                      <div>
                        <p className="font-black">Vérification finale des 27 secondes en cours...</p>
                        <p className="text-[11px] opacity-85 mt-0.5">
                          Le téléchargement est verrouillé jusqu’à la confirmation complète de la durée réelle du fichier MP4 final.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300/70 dark:border-emerald-700/60 p-3.5 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-black">
                          Vidéo MP4 complète vérifiée ({previewVerifiedDurationSec}s · {videoArtifact.frameCount} images) !
                        </p>
                        <p className="text-[11px] opacity-85 mt-0.5">
                          Le fichier téléchargé est identique à 100 % à la vidéo affichée dans l’aperçu, de l’intro jusqu’à la dernière seconde de l’outro.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Télécharger & Copier légende */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={!isReadyForVerifiedDownload}
                      onClick={handleDownloadVideo}
                      className="px-4 py-3 rounded-2xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] hover:from-[#38BDF8] hover:to-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-black shadow-md inline-flex items-center justify-center gap-2 transition active:scale-95"
                    >
                      <Download className="w-4 h-4 text-amber-300" />
                      <span>
                        {isReadyForVerifiedDownload
                          ? `Télécharger MP4 complet (${previewVerifiedDurationSec}s)`
                          : 'Vérification 27s en cours...'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-[#081736] hover:bg-slate-200 dark:hover:bg-[#0B204A] border border-slate-200 dark:border-blue-800/60 text-slate-800 dark:text-sky-100 text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
                    >
                      {copiedCaption ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedCaption ? 'Texte copié !' : 'Copier texte & pronostics'}</span>
                    </button>
                  </div>

                  {/* Partage ciblé TikTok / Facebook / WhatsApp / Telegram (sur validation manuelle) */}
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#040E24] border border-slate-200 dark:border-blue-800/60 p-4 space-y-3">
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Share2 className="w-4 h-4 text-amber-500" />
                      <span>Partager manuellement (Format 9:16)</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['TikTok', 'Facebook', 'WhatsApp', 'Telegram'] as const).map((plat) => (
                        <button
                          key={plat}
                          type="button"
                          disabled={!isReadyForVerifiedDownload}
                          onClick={() => handleNativeShareVideo(plat)}
                          className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#081736] hover:border-amber-400 disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200 dark:border-blue-800/60 text-slate-900 dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition active:scale-95"
                        >
                          <Play className="w-3.5 h-3.5 text-[#0EA5E9] dark:text-amber-400" />
                          <span>{plat}</span>
                        </button>
                      ))}
                    </div>

                    {shareFeedback && (
                      <p className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                        {shareFeedback}
                      </p>
                    )}

                    {/* Envoi direct au canal Telegram (Admin uniquement + confirmation explicite requise) */}
                    {isAdmin && (
                      <div className="pt-2 border-t border-slate-200 dark:border-blue-900/60 space-y-2">
                        {!confirmTelegramOpen ? (
                          <button
                            type="button"
                            disabled={!isReadyForVerifiedDownload}
                            onClick={() => setConfirmTelegramOpen(true)}
                            className="w-full px-4 py-2.5 rounded-xl bg-[#0088cc] hover:bg-[#0077b5] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-black inline-flex items-center justify-center gap-2 transition"
                          >
                            <Send className="w-4 h-4" />
                            <span>Publier sur le canal Telegram (Validation requise)</span>
                          </button>
                        ) : (
                          <div className="rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-300 dark:border-sky-700 p-3 space-y-2">
                            <p className="text-[11px] font-bold text-sky-900 dark:text-sky-200">
                              Confirmez-vous avoir prévisualisé la vidéo et souhaitez-vous l’envoyer maintenant sur le canal Telegram ?
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isPublishingTelegram}
                                onClick={handleConfirmPublishTelegram}
                                className="flex-1 px-3 py-2 rounded-xl bg-[#0088cc] hover:bg-[#0077b5] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>{isPublishingTelegram ? 'Envoi...' : 'Oui, publier maintenant'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isPublishingTelegram}
                                onClick={() => setConfirmTelegramOpen(false)}
                                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white text-xs font-bold"
                              >
                                Annuler
                              </button>
                            </div>
                          </div>
                        )}

                        {telegramResult && (
                          <p
                            className={`text-[11px] font-bold ${
                              telegramResult.ok
                                ? 'text-emerald-600 dark:text-emerald-300'
                                : 'text-rose-600 dark:text-rose-300'
                            }`}
                          >
                            {telegramResult.msg}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

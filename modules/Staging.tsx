
import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { useNexus } from '../core/NexusContext';
import { 
    synthesizeNarrative, 
    refineContent,
    refineManualTopic 
} from '../services/brain';
import {
    shareToplatform,
    prepareContentForPlatform,
    copyToClipboard,
} from '../services/share';
import { generateWithGemini, pasteImageViaRPA } from '../services/imageGen';
import { IntelItem, NarrativePayload, Platform } from '../types';
import {
    FileText, Image as ImageIcon, Youtube, Trash2, PenTool,
    Sparkles, Copy, Check, Twitter, Facebook, Instagram, Video, Send,
    CheckCircle2, Globe, Edit3, Plus, Rocket, X, RefreshCw,
    Wand2, MessageSquare, ArrowRight, ArrowLeft, ExternalLink,
    ImagePlus, Film, Zap, Search, LayoutTemplate, Play, Newspaper, Link, Loader2
} from 'lucide-react';
import {
    getProfiles, createProfile, deleteProfile, isBackendAvailable,
    MediaProfile, savePost, saveArchive, updateArchive, ContentArchive
} from '../services/api';

const PUBLISH_PLATFORMS = [
    { id: 'WORDPRESS' as Platform, name: 'WordPress', icon: Newspaper, color: 'bg-blue-700' },
    { id: Platform.FACEBOOK, name: 'Facebook', icon: Facebook, color: 'bg-blue-600' },
    { id: Platform.INSTAGRAM, name: 'Instagram', icon: Instagram, color: 'bg-gradient-to-r from-purple-500 to-pink-500' },
    { id: Platform.X, name: 'X', icon: Twitter, color: 'bg-blue-600' },
    { id: Platform.TIKTOK, name: 'TikTok', icon: Video, color: 'bg-zinc-900' },
    { id: Platform.YOUTUBE, name: 'YouTube', icon: Youtube, color: 'bg-red-600' },
];

interface PublishStatus {
    platform: string;
    status: 'idle' | 'publishing' | 'success' | 'copied';
}

type Step = 1 | 2 | 3;

interface AutoSaveState {
    draft: NarrativePayload | null;
    selectedId: string | null;
    step: Step;
    editables: {
        headline: string;
        article: string;
        tweets: string[];
        facebook: string;
        instagram: string;
        video: string;
        visualPrompt: string;
    };
    media: {
        web: string | null;
        social: string | null;
    }
}

export const Staging: React.FC = () => {
    const { queue, config, addLog, clearQueue } = useNexus();

    // Core state
    const [selected, setSelected] = useState<IntelItem | null>(null);
    const [draft, setDraft] = useState<NarrativePayload | null>(null);
    const [currentStep, setCurrentStep] = useState<Step>(1);

    // Async state
    const [generating, setGenerating] = useState(false);
    const [refining, setRefining] = useState(false);
    const [generatingMedia, setGeneratingMedia] = useState(false);

    // Inputs
    const [extraContext, setExtraContext] = useState('');
    const [feedback, setFeedback] = useState('');
    const [imageSearchQuery, setImageSearchQuery] = useState('');

    // Editable Content
    const [editableHeadline, setEditableHeadline] = useState('');
    const [editableArticle, setEditableArticle] = useState('');
    const [editableTweets, setEditableTweets] = useState<string[]>([]);
    const [editableFacebook, setEditableFacebook] = useState('');
    const [editableInstagram, setEditableInstagram] = useState('');
    const [editableVideoScript, setEditableVideoScript] = useState('');
    const [editableVisualPrompt, setEditableVisualPrompt] = useState('');

    // Media Content
    // Media Content (Enhanced)
    const [selectedImages, setSelectedImages] = useState<string[]>([]); // Max 3 selections
    const [mediaCandidates, setMediaCandidates] = useState<string[]>([]); // Search results
    const [generatedCandidates, setGeneratedCandidates] = useState<string[]>([]); // Gemini results
    const [imagePrompt, setImagePrompt] = useState("");
    const [isGeneratingImage, setIsGeneratingImage] = useState(false);

    // Legacy support (mapped to selectedImages)
    const webImage = selectedImages[0] || null;
    const socialThumbnail = selectedImages[0] || null;

    // Video Engine State
    const [isRendering, setIsRendering] = useState(false);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // UI
    const [publishStatus, setPublishStatus] = useState<Record<string, PublishStatus>>({});
    const [showRemoteBrowser, setShowRemoteBrowser] = useState(false);
    const [remoteView, setRemoteView] = useState<{ image: string, url: string } | null>(null);
    const [remoteLoading, setRemoteLoading] = useState(false);
    const remoteTimerRef = React.useRef<any>(null);

    // Thread state - tracks progress of Twitter thread publishing
    const [threadCurrentIdx, setThreadCurrentIdx] = useState(0);
    const [lastTweetUrl, setLastTweetUrl] = useState('');
    const [tweetUrlInput, setTweetUrlInput] = useState('');

    // Effect to poll remote browser screenshot
    React.useEffect(() => {
        if (showRemoteBrowser) {
            remoteTimerRef.current = setInterval(async () => {
                try {
                    const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
                    const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
                    const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';
                    
                    const res = await fetch(`${API_BASE}/browser/screenshot`);
                    if (res.ok) {
                        const data = await res.json();
                        setRemoteView(data);
                    }
                } catch (e) {}
            }, 300);
        } else {
            clearInterval(remoteTimerRef.current);
        }
        return () => clearInterval(remoteTimerRef.current);
    }, [showRemoteBrowser]);

    const handleRemoteInteract = async (action: string, data: any) => {
        try {
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
            const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

            await fetch(`${API_BASE}/browser/interact`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, ...data })
            });
        } catch (e) {}
    };

    const [remoteError, setRemoteError] = useState<string | null>(null);

    const handleOpenControlBrowser = async (url?: string) => {
        try {
            setRemoteLoading(true);
            setRemoteError(null);
            setShowRemoteBrowser(true);
            
            // 1. Prepare Media (Sync selected images to server)
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
            const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

            if (selectedImages.length > 0) {
                await fetch(`${API_BASE}/browser/prepare-media`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mediaUrls: selectedImages })
                });
            }

            // 2. Open Tab (Pestaña en el mismo explorador)
            let targetUrl = url;
            if (!targetUrl) {
                if (activePreviewTab === Platform.X) targetUrl = 'https://x.com/compose/post';
                else if (activePreviewTab === Platform.FACEBOOK) targetUrl = 'https://facebook.com';
                else targetUrl = 'https://google.com';
            }

            // Abrimos la pestaña real en el explorador del usuario
            window.open(targetUrl, '_blank');

            // 3. RPA PASTE: Esperar a que el usuario vea la pestaña y luego pegar
            addLog('INFO', 'Pestaña abierta. Preparando pegado RPA en el explorador local...', 'SYSTEM');
            setTimeout(() => {
                handleRemotePaste();
            }, 3000); 
            
            setRemoteLoading(false);
        } catch (e) {
            setRemoteLoading(false);
            setRemoteError('CONNECTION_ERROR');
        }
    };

    const handleRemoteFill = async () => {
        try {
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
            const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

            let text = '';
            if (activePreviewTab === Platform.X) text = editableTweets[currentTweetIndex] || editableHeadline;
            else if (activePreviewTab === Platform.FACEBOOK) text = editableFacebook || editableHeadline;

            await fetch(`${API_BASE}/browser/fill`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    text, 
                    platform: activePreviewTab,
                    mediaUrls: selectedImages 
                })
            });
            addLog('SUCCESS', 'Autocompletado remoto ejecutado con éxito.', 'SYSTEM');
        } catch (e) {}
    };

    const handleRemotePaste = async (platform?: string) => {
        try {
            const rpaPlatform = platform || activePreviewTab;
            addLog('INFO', `Ejecutando RPA para ${rpaPlatform}...`, 'SYSTEM');
            const threadTweets = (rpaPlatform === 'x' || rpaPlatform === 'X') ? editableTweets.slice(1) : undefined;
            const result = await pasteImageViaRPA(rpaPlatform, undefined, threadTweets);
            if (result.success) {
                addLog('SUCCESS', `AutoGUI activo. ¡Suelta el teclado y ratón!`, 'SYSTEM');
            } else {
                addLog('WARN', result.error || 'El pegado RPA falló.', 'SYSTEM');
            }
        } catch (e) {}
    };

    // Publicar auto hilo
    const handlePublishTweet = async () => {
        const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
        const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
        const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

        const text = editableTweets[0] || '';
        const intentUrl = `https://x.com/intent/post?text=${encodeURIComponent(text)}`;

        if (selectedImages.length > 0) {
            await fetch(`${API_BASE}/browser/prepare-media`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mediaUrls: selectedImages })
            });
        }

        window.open(intentUrl, '_blank');
        setTimeout(() => handleRemotePaste('x'), 2000); // 2 segundos para que abra
        addLog('SUCCESS', `Ventana de X abierta. El AutoGUI publicará todo en breve.`, 'SYSTEM');
    };

    const [showManualCreate, setShowManualCreate] = useState(false);
    const [manualHeadline, setManualHeadline] = useState('');
    const [manualSnippet, setManualSnippet] = useState('');
    const [isRefiningManual, setIsRefiningManual] = useState(false);

    // Video Editor State
    const [showVideoEditor, setShowVideoEditor] = useState(false);
    const [videoSettings, setVideoSettings] = useState({
        style: 'documentary',
        voice: 'es-ES-AlvaroNeural',
        durationPerImage: 5,
        useMusic: true
    });
    const [copied, setCopied] = useState<string | null>(null);
    const [activePreviewTab, setActivePreviewTab] = useState<string>('WORDPRESS');
    const [manualSearchQuery, setManualSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [archiveId, setArchiveId] = useState<string | null>(null); // Tracks current DB record
    const [isSavingArchive, setIsSavingArchive] = useState(false);
    const [archiveSaved, setArchiveSaved] = useState(false);

    // --- WORDPRESS STATE (aislado por perfil/medio) ---
    // La clave del localStorage se prefija con el profileId para que cada medio
    // tenga sus propias credenciales de WordPress completamente separadas.
    const wpStorageKey = `nexus_wp_config_${config.profileId || config.orgName || 'default'}`;

    const [wpConfig, setWpConfig] = useState(() => {
        try {
            const key = `nexus_wp_config_${config.profileId || config.orgName || 'default'}`;
            const saved = localStorage.getItem(key);
            if (saved) {
                const parsed = JSON.parse(saved);
                return {
                    siteUrl: parsed.siteUrl || import.meta.env.VITE_WP_SITE_URL || '',
                    username: parsed.username || import.meta.env.VITE_WP_USERNAME || '',
                    appPassword: parsed.appPassword || import.meta.env.VITE_WP_APP_PASSWORD || '',
                };
            }
        } catch {}
        return {
            siteUrl: import.meta.env.VITE_WP_SITE_URL || '',
            username: import.meta.env.VITE_WP_USERNAME || '',
            appPassword: import.meta.env.VITE_WP_APP_PASSWORD || '',
        };
    });
    const [wpTesting, setWpTesting] = useState(false);
    const [wpConnected, setWpConnected] = useState(false);
    const [wpSiteName, setWpSiteName] = useState('');
    const [wpCategories, setWpCategories] = useState<{id:number;name:string;count:number}[]>([]);
    const [wpSelectedCategories, setWpSelectedCategories] = useState<number[]>([]);
    const [wpPublishStatus, setWpPublishStatus] = useState<'draft' | 'publish'>('publish');
    const [wpPublishing, setWpPublishing] = useState(false);
    const [wpPublishedPost, setWpPublishedPost] = useState<{postUrl:string;editUrl:string;postId:number} | null>(null);
    const [wpError, setWpError] = useState<string | null>(null);
    const [wpShowConfig, setWpShowConfig] = useState(false);

    // --- AUTOSAVE & RESTORE ---
    useEffect(() => {
        const saved = localStorage.getItem('nexus_autosave');
        if (saved) {
            try {
                const data: AutoSaveState = JSON.parse(saved);
                if (data.selectedId) {
                    // Try to restore state
                    if (data.draft) {
                        setDraft(data.draft);
                        setEditableHeadline(data.editables.headline);
                        setEditableArticle(data.editables.article);
                        setEditableTweets(data.editables.tweets);
                        setEditableFacebook(data.editables.facebook);
                        setEditableInstagram(data.editables.instagram || '');
                        setEditableVideoScript(data.editables.video);
                        setEditableVisualPrompt(data.editables.visualPrompt);
                        setSelectedImages([data.media.web, data.media.social].filter(Boolean));
                        setCurrentStep(data.step);

                        const found = queue.find(q => q.id === data.selectedId);
                        if (found) setSelected(found);
                        else {
                            setSelected({
                                id: data.selectedId,
                                headline: data.editables.headline,
                                source: Platform.WEB, // Fixed: Use valid Platform enum
                                snippet: data.editables.article.slice(0, 100),
                                author: 'System Restored',
                                timestamp: new Date().toLocaleTimeString(),
                                rawDate: Date.now(),
                                url: '',
                                viralityScore: 0,
                                indignationScore: 0,
                                cognitiveThreat: 0,
                                sentiment: 'NEU',
                                semanticTags: [],
                                tokens: 0
                            } as IntelItem);
                        }
                    }
                }
            } catch (e) { console.error('Autosave load error', e); }
        }
    }, []);

    useEffect(() => {
        if (!selected) return;
        const state: AutoSaveState = {
            draft,
            selectedId: selected.id,
            step: currentStep,
            editables: {
                headline: editableHeadline,
                article: editableArticle,
                tweets: editableTweets,
                facebook: editableFacebook,
                instagram: editableInstagram,
                video: editableVideoScript,
                visualPrompt: editableVisualPrompt
            },
            media: {
                web: selectedImages[0] || null,
                social: selectedImages[1] || null
            }
        };
        localStorage.setItem('nexus_autosave', JSON.stringify(state));
    }, [selected, draft, currentStep, editableHeadline, editableArticle, editableTweets, editableFacebook, editableInstagram, editableVideoScript, editableVisualPrompt, selectedImages]);

    // --- AUTO-POPULATE MEDIA ---
    useEffect(() => {
        if (currentStep === 2) {
            if (!imagePrompt && editableHeadline) {
                setImagePrompt(`${editableHeadline}. Fotografía periodística, alta resolución, 4k, realista.`);
                // Pre-fill search query too
                setManualSearchQuery(editableHeadline.split(' ').slice(0, 4).join(' '));
            }
            if (mediaCandidates.length === 0 && editableHeadline) {
                // Auto-trigger Real Search
                const query = editableHeadline.split(' ').slice(0, 4).join(' ');
                handleRealSearch(query);
            }
        }
    }, [currentStep, editableHeadline]);

    // --- AUTO-POPULATE ON SELECTION ---
    useEffect(() => {
        if (selected && !draft) {
            setEditableHeadline(selected.headline);
            setEditableArticle(selected.snippet || '');
            // Also reset feedback and extra context
            setFeedback('');
            setExtraContext('');
        }
    }, [selected, draft]);

    // --- PASTE LISTENER ---
    useEffect(() => {
        const handlePaste = (e: ClipboardEvent) => {
            if (currentStep !== 2) return;
            const items = e.clipboardData?.items;
            if (!items) return;

            for (const item of items) {
                if (item.type.indexOf('image') !== -1) {
                    const blob = item.getAsFile();
                    if (blob) {
                        const url = URL.createObjectURL(blob);
                        setMediaCandidates(prev => [url, ...prev]);
                        addLog('SUCCESS', 'Imagen pegada desde portapapeles', 'MEDIA');
                    }
                }
            }
        };
        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [currentStep]);


    // --- HANDLERS ---

    const handleGenerate = async () => {
        if (!selected) return;
        setGenerating(true);
        // Do not clear draft entirely yet, so we can keep using editable fields
        setArchiveId(null); 
        setArchiveSaved(false);
        addLog('INFO', 'Generando paquete completo basado en el tema actual...', 'BRAIN');

        // USE EDITABLE FIELDS IF AVAILABLE (to respect user refinements)
        const currentIntel: IntelItem = {
            ...selected,
            headline: editableHeadline || selected.headline,
            snippet: editableArticle || selected.snippet
        };

        const payload = await synthesizeNarrative(currentIntel, config, extraContext);

        if (payload && payload.headline) {
            setDraft(payload);
            setEditableHeadline(payload.headline);
            setEditableArticle(payload.articleHtml);
            setEditableTweets(payload.twitterThread);
            setEditableFacebook(payload.facebookPost);
            setEditableInstagram(payload.instagramPost || '');
            setEditableVideoScript(payload.videoScript);
            setEditableVisualPrompt(payload.visualPrompt);
            
            // Step forward
            setCurrentStep(2); // Jump to Multimedia Studio
            
            addLog('SUCCESS', 'Paquete completo generado con éxito.', 'BRAIN');
            
            // Auto-archive
            try {
                const archResult = await saveArchive({
                    profileId: config.profileId || 'default',
                    orgName: config.orgName,
                    adversary: config.adversary,
                    source: {
                        headline: currentIntel.headline,
                        url: selected.url,
                        platform: selected.source,
                        snippet: currentIntel.snippet,
                    },
                    content: {
                        headline: payload.headline,
                        article: payload.articleHtml,
                        tweets: payload.twitterThread,
                        facebook: payload.facebookPost,
                        instagram: payload.instagramPost || '',
                        videoScript: payload.videoScript,
                        visualPrompt: payload.visualPrompt,
                    },
                    media: { images: [] },
                    status: 'draft',
                    publishedPlatforms: [],
                });
                if (archResult.success && archResult.data) {
                    setArchiveId(archResult.data.id);
                }
            } catch (e) {}
        } else {
            addLog('CRIT', 'Error en generación. Intenta de nuevo o revisa la consola.', 'BRAIN');
        }
        setGenerating(false);
    };

    const handleRefine = async () => {
        if (!draft || !feedback.trim()) return;
        setRefining(true);
        const current: NarrativePayload = {
            headline: editableHeadline,
            articleHtml: editableArticle,
            twitterThread: editableTweets,
            facebookPost: editableFacebook,
            instagramPost: editableInstagram,
            videoScript: editableVideoScript,
            visualPrompt: editableVisualPrompt
        };
        const refined = await refineContent(current, feedback);
        if (refined && refined.headline) {
            setDraft(refined);
            setEditableHeadline(refined.headline);
            setEditableArticle(refined.articleHtml);
            setEditableTweets(refined.twitterThread);
            setEditableFacebook(refined.facebookPost);
            setEditableInstagram(refined.instagramPost || '');
            setEditableVideoScript(refined.videoScript);
            setEditableVisualPrompt(refined.visualPrompt);
            setFeedback('');
        }
        setRefining(false);
    };

    const handleRefineManual = async () => {
        const topic = manualHeadline || manualSnippet;
        if (!topic.trim()) return;
        
        setIsRefiningManual(true);
        try {
            const result = await refineManualTopic(topic, config);
            if (result) {
                setManualHeadline(result.headline);
                setManualSnippet(result.snippet);
                addLog('SUCCESS', 'Tema refinado con IA.', 'BRAIN');
            }
        } catch(e) {}
        setIsRefiningManual(false);
    };

    const handleCopy = async (text: string, label: string) => {
        await copyToClipboard(text);
        setCopied(label);
        setTimeout(() => setCopied(null), 2000);
    };

    /**
     * Persist the full content package to the backend archive.
     * Creates a new record when called the first time, then updates it
     * as more platforms are published.
     */
    const handleSaveToArchive = async (
        newPlatform?: string,
        status: 'draft' | 'approved' | 'published' = 'approved'
    ) => {
        if (!draft && !editableHeadline) return;
        setIsSavingArchive(true);

        const payload = {
            profileId: config.profileId || 'default',
            orgName: config.orgName,
            adversary: config.adversary,
            source: {
                headline: selected?.headline || editableHeadline,
                url: selected?.url || '',
                platform: selected?.source || 'MANUAL',
                snippet: selected?.snippet || '',
            },
            content: {
                headline: editableHeadline,
                article: editableArticle,
                tweets: editableTweets,
                facebook: editableFacebook,
                instagram: editableInstagram,
                videoScript: editableVideoScript,
                visualPrompt: editableVisualPrompt,
            },
            media: {
                images: selectedImages,
                videoUrl: videoUrl || undefined,
            },
            status,
            publishedPlatforms: newPlatform ? [newPlatform] : [],
        };

        if (archiveId) {
            // Update existing record: merge new platform into publishedPlatforms
            await updateArchive(archiveId, {
                content: payload.content,
                media: payload.media,
                status,
                ...(newPlatform ? { publishedPlatforms: [] } : {}), // backend will merge
            });
        } else {
            const result = await saveArchive(payload as Omit<ContentArchive, 'id' | 'createdAt' | 'updatedAt'>);
            if (result.success && result.data) {
                setArchiveId(result.data.id);
            }
        }

        setIsSavingArchive(false);
        setArchiveSaved(true);
        setTimeout(() => setArchiveSaved(false), 3000);
        addLog('SUCCESS', `Paquete completo archivado en memoria persistente.`, 'ARCHIVE');
    };

    const nextStep = () => setCurrentStep(s => Math.min(s + 1, 3) as Step);
    const prevStep = () => setCurrentStep(s => Math.max(s - 1, 1) as Step);

    // Persist WP credentials to localStorage — namespaced por perfil/medio
    useEffect(() => {
        if (wpConfig.siteUrl || wpConfig.username) {
            localStorage.setItem(wpStorageKey, JSON.stringify(wpConfig));
        }
    }, [wpConfig, wpStorageKey]);

    // Reload WP config when the active profile/medio changes
    useEffect(() => {
        try {
            const saved = localStorage.getItem(wpStorageKey);
            if (saved) {
                const parsed = JSON.parse(saved);
                setWpConfig({
                    siteUrl: parsed.siteUrl || import.meta.env.VITE_WP_SITE_URL || '',
                    username: parsed.username || import.meta.env.VITE_WP_USERNAME || '',
                    appPassword: parsed.appPassword || import.meta.env.VITE_WP_APP_PASSWORD || '',
                });
            } else {
                // Nuevo medio sin credenciales WP guardadas
                setWpConfig({
                    siteUrl: import.meta.env.VITE_WP_SITE_URL || '',
                    username: import.meta.env.VITE_WP_USERNAME || '',
                    appPassword: import.meta.env.VITE_WP_APP_PASSWORD || '',
                });
            }
            // Reset connection state when switching profiles
            setWpConnected(false);
            setWpSiteName('');
            setWpCategories([]);
            setWpSelectedCategories([]);
            setWpPublishedPost(null);
            setWpError(null);
        } catch {}
    }, [config.profileId, config.orgName]);

    // Auto-open WP config when switching to WORDPRESS tab and not yet connected
    useEffect(() => {
        if (activePreviewTab === 'WORDPRESS' && !wpConnected) {
            setWpShowConfig(true);
        }
    }, [activePreviewTab]);

    // --- WORDPRESS HANDLERS ---
    const handleWpTest = async () => {
        if (!wpConfig.siteUrl || !wpConfig.username || !wpConfig.appPassword) return;
        setWpTesting(true);
        setWpError(null);
        try {
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const API_BASE = viteBackendUrl ? `${viteBackendUrl.replace(/\/$/, '')}/api` : '/api';
            const res = await fetch(`${API_BASE}/wordpress/test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(wpConfig)
            });
            const data = await res.json();
            if (data.success) {
                setWpConnected(true);
                setWpSiteName(data.siteName || wpConfig.siteUrl);
                addLog('SUCCESS', `WordPress conectado: ${data.siteName} (${data.userName})`, 'WORDPRESS');
                // Load categories
                const catRes = await fetch(`${API_BASE}/wordpress/categories?siteUrl=${encodeURIComponent(wpConfig.siteUrl)}&username=${encodeURIComponent(wpConfig.username)}&appPassword=${encodeURIComponent(wpConfig.appPassword)}`);
                const catData = await catRes.json();
                if (catData.categories) setWpCategories(catData.categories);
                setWpShowConfig(false);
            } else {
                setWpError(data.error || 'Credenciales incorrectas');
            }
        } catch (e: any) {
            setWpError(e.message);
        }
        setWpTesting(false);
    };

    const handlePublishWordPress = async () => {
        if (!wpConnected || !editableHeadline || !editableArticle) return;
        setWpPublishing(true);
        setWpError(null);
        setWpPublishedPost(null);
        try {
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const API_BASE = viteBackendUrl ? `${viteBackendUrl.replace(/\/$/, '')}/api` : '/api';
            // Extract tags from semantic tags if available
            const tags = selected?.semanticTags?.slice(0, 5) || [];
            const res = await fetch(`${API_BASE}/wordpress/publish`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...wpConfig,
                    title: editableHeadline,
                    content: editableArticle,
                    status: wpPublishStatus,
                    categories: wpSelectedCategories,
                    imageUrl: selectedImages[0] || null,
                    excerpt: editableArticle.replace(/<[^>]*>/g, '').slice(0, 160),
                    tags,
                })
            });
            const data = await res.json();
            if (data.success) {
                setWpPublishedPost({ postUrl: data.postUrl, editUrl: data.editUrl, postId: data.postId });
                addLog('SUCCESS', `Publicado en WordPress → ${data.postUrl}`, 'WORDPRESS');
                // Archive the post
                try {
                    await savePost({ profileId: config.profileId || 'default', platform: 'WORDPRESS', content: editableHeadline, mediaUrl: data.postUrl });
                } catch {}
            } else {
                setWpError(data.error || 'Error al publicar');
                addLog('CRIT', `Error WordPress: ${data.error}`, 'WORDPRESS');
            }
        } catch (e: any) {
            setWpError(e.message);
        }
        setWpPublishing(false);
    };

    const handleCreateManual = () => {
        if (!manualHeadline.trim()) return;
        const intel: IntelItem = {
            id: `m_${Date.now()}`,
            headline: manualHeadline,
            snippet: manualSnippet || manualHeadline,
            source: Platform.WEB,
            author: config.orgName,
            timestamp: new Date().toLocaleTimeString(),
            rawDate: Date.now(),
            url: '',
            viralityScore: 80,
            indignationScore: 50,
            cognitiveThreat: 50,
            sentiment: 'NEU',
            semanticTags: [],
            tokens: 0
        };
        setSelected(intel);
        setShowManualCreate(false);
        setManualHeadline('');
        setManualSnippet('');
        setCurrentStep(1);
    };

    // --- MULTIMEDIA LOGIC ---

    // Toggle image selection (Max 3)
    const toggleImageSelection = (url: string) => {
        if (selectedImages.includes(url)) {
            setSelectedImages(prev => prev.filter(i => i !== url));
        } else {
            if (selectedImages.length >= 3) {
                addLog('WARN', 'Máximo 3 imágenes permitidas.', 'SYSTEM');
                return;
            }
            setSelectedImages(prev => [...prev, url]);
        }
    };

    // Generate Images with Gemini Nano Banana Models
    const handleGenerateImage = async () => {
        if (!imagePrompt) return;
        setIsGeneratingImage(true);
        addLog('INFO', `🎨 Generando imágenes con Gemini AI (Motor en Cascada)...`, 'AI_GEN');

        try {
            const result = await generateWithGemini(imagePrompt);

            if (result.success && result.image?.url) {
                setGeneratedCandidates([result.image.url]);
                addLog('SUCCESS', `✅ Imagen generada con Gemini.`, 'AI_GEN');
            } else {
                addLog('WARN', `Error Gemini: ${result.error}. Usando respaldo Pollinations...`, 'AI_GEN');
                // Pollinations Fallback
                const seed = Math.floor(Math.random() * 99999);
                const safePrompt = encodeURIComponent(imagePrompt);
                const fallback = [
                    `https://image.pollinations.ai/prompt/${safePrompt}?seed=${seed}&width=1280&height=720&nologo=true`,
                ];
                setGeneratedCandidates(fallback);
                addLog('SUCCESS', '✅ Imagen generada con método de respaldo.', 'AI_GEN');
            }

        } catch (e: any) {
            console.error('Image generation error:', e);
            addLog('ERROR', `Error crítico: ${e.message}`, 'AI_GEN');
        } finally {
            setIsGeneratingImage(false);
        }
    };

    // Manual Upload
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                const url = URL.createObjectURL(file);

                if (file.type.startsWith('video/')) {
                    setVideoUrl(url);
                    addLog('SUCCESS', 'Video manual cargado.', 'SYSTEM');
                } else {
                    setMediaCandidates(prev => [url, ...prev]);
                    if (selectedImages.length < 3) {
                        setSelectedImages(prev => [...prev, url]);
                    }
                }
            }
        }
    };

    // Real Web Search Handler (Google and Fallbacks)
    const handleRealSearch = async (autoQuery?: string) => {
        let baseQuery = autoQuery || manualSearchQuery;
        if (!baseQuery && editableHeadline) {
             baseQuery = editableHeadline.split(' ').slice(0, 4).join(' ');
        }
        if (!baseQuery) return;

        setIsSearching(true);
        addLog('INFO', `Maximizando inteligencia de búsqueda visual...`, 'AGENT_WEB');

        let queriesToSearch = [baseQuery];

        // 0. OPTIMIZACIÓN INTELIGENTE DE BÚSQUEDA
        try {
            const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
            if (apiKey) {
                const ai = new GoogleGenAI({ apiKey });
                const prompt = `Actúa como un analista de medios. El usuario quiere encontrar imágenes periodísticas para esta noticia: "${editableHeadline || baseQuery}". Genera 3 o 4 términos de búsqueda muy concisos, cortos y directos para buscar en Google Images que traigan las mejores fotos reales, lugares u objetos clave relacionados. Por ejemplo, si es "Petro construirá refinería de esmeraldas", devuelve: "Gustavo Petro", "Refineria de esmeraldas", "Esmeraldas Colombia". Devuélvelos separados por la barra vertical (|), sin comillas ni listas.`;
                const result = await ai.models.generateContent({
                    model: 'gemini-3.1-flash-lite',
                    contents: prompt,
                });
                if (result.text) {
                     const smartQueries = result.text.split('|').map(q => q.trim()).filter(q => q.length > 0 && q.length < 50);
                     if (smartQueries.length > 0) {
                         queriesToSearch = smartQueries;
                         addLog('SUCCESS', `Búsqueda inteligente: ${queriesToSearch.join(' | ')}`, 'AGENT_WEB');
                     }
                }
            }
        } catch (e: any) {
            console.warn("Intelligent search expansion failed", e.message);
        }

        try {
            let allCandidates: string[] = [];
            const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
            const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
            const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

            // Query our backend search scraper for each term
            for (const query of queriesToSearch) {
                try {
                    const searchUrl = `${API_BASE}/search/images?q=${encodeURIComponent(query)}`;
                    const res = await fetch(searchUrl);
                    if (res.ok) {
                        const urls = await res.json();
                        if (Array.isArray(urls)) {
                            allCandidates = [...allCandidates, ...urls];
                        }
                    }
                } catch (err: any) {
                    console.warn(`Image Search helper falló para "${query}":`, err.message);
                }
            }

            if (allCandidates.length > 0) {
                const unique = [...new Set(allCandidates)];
                setMediaCandidates(unique.slice(0, 16));
                addLog('SUCCESS', `Búsqueda Web: ${unique.length} imágenes reales encontradas.`, 'AGENT_WEB');
                setIsSearching(false);
                return; // Exit on success
            } else {
                addLog('WARN', `Búsqueda de imágenes falló en backend. Intentando fallback...`, 'SYSTEM');
            }

            const queryToUse = queriesToSearch[0]; // Fallback if direct scraper fails entirely

            // 2. Bing Fallback
            addLog('INFO', 'Activando fallback a Bing Images...', 'AGENT_WEB');
            const keywords = encodeURIComponent(queryToUse);
            const results = [
                `https://tse1.mm.bing.net/th?q=${keywords}&w=800&c=7&rs=1&p=0&dpr=2&pid=InlineBlock&mkt=es-ES&adlt=moderate&t=${Date.now()}`,
                `https://tse2.mm.bing.net/th?q=${keywords}%20news&w=800&c=7&rs=1&p=0&dpr=2&pid=InlineBlock&mkt=es-ES&adlt=moderate&t=${Date.now()}`,
                `https://tse3.mm.bing.net/th?q=${keywords}%20official&w=800&c=7&rs=1&p=0&dpr=2&pid=InlineBlock&mkt=es-ES&adlt=moderate&t=${Date.now()}`,
                `https://tse4.mm.bing.net/th?q=${keywords}%20logo&w=500&c=7&rs=1&p=0&dpr=2&pid=InlineBlock&mkt=es-ES&adlt=moderate&t=${Date.now()}`
            ];
            setMediaCandidates(results);
            addLog('SUCCESS', `Bing: 4 imágenes de respaldo generadas.`, 'AGENT_WEB');
        } catch (e) {
            addLog('ERROR', 'Error al buscar imágenes.', 'SYSTEM');
        } finally {
            setIsSearching(false);
        }
    };

    // Video Generation using Python Backend
    const handleVideoGeneration = async () => {
        if (selectedImages.length === 0) {
            addLog('WARN', 'Selecciona al menos 1 imagen para crear el video.', 'SYSTEM');
            return;
        }
        setPublishStatus(prev => ({ ...prev, [Platform.YOUTUBE]: { platform: Platform.YOUTUBE, status: 'publishing' } }));

        try {
            addLog('INFO', 'Iniciando motor de renderizado de video...', 'VIDEO_ENGINE');

            // Call Python Backend
            const response = await fetch('http://localhost:8000/render', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    images: selectedImages,
                    script: editableVideoScript,
                    headline: editableHeadline
                })
            });

            const data = await response.json();
            if (data.video_path) {
                // Assuming backend runs on same machine/network, use localhost:8000 to serve static file
                // We need to map the file path to a URL. 
                // Since this is a local tool, we might need the backend to return a URL or serve the output dir.
                // For now, let's assume the backend serves it at /output/filename
                const fileName = data.video_path.split(/[\\/]/).pop();
                const videoUrl = `http://localhost:8000/output/${fileName}`;

                setVideoUrl(videoUrl);
                addLog('SUCCESS', 'Video renderizado correctamente.', 'VIDEO_ENGINE');
            }
        } catch (e) {
            console.error(e);
            addLog('ERROR', 'Error al generar video. Asegúrate de que el motor de video esté corriendo en puerto 8000.', 'VIDEO_ENGINE');
        } finally {
            setPublishStatus(prev => ({ ...prev, [Platform.YOUTUBE]: { platform: Platform.YOUTUBE, status: 'idle' } }));
        }
    };

    // --- UTILS ---

    const downloadAsset = async (url: string, filename: string) => {
        try {
            const response = await fetch(url);
            const blob = await response.blob();
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            return true;
        } catch (e) {
            console.error('Download failed', e);
            window.open(url, '_blank');
            return false;
        }
    };

    // Helper: Convert image URL to PNG Blob for clipboard compatibility
    const urlToClipboardBlob = async (url: string): Promise<Blob | null> => {
        try {
            // Determine if we need to use the backend proxy for CORS
            let fetchUrl = url;
            if (url.startsWith('http') && !url.includes(window.location.host)) {
                const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
                const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
                const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';
                fetchUrl = `${API_BASE}/rss?url=${encodeURIComponent(url)}`;
            }

            const response = await fetch(fetchUrl);
            const blob = await response.blob();
            
            // If it's already a PNG, we might be able to use it directly
            if (blob.type === 'image/png') return blob;

            // Otherwise, convert to PNG via canvas for clipboard compatibility
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return resolve(null);
                    ctx.drawImage(img, 0, 0);
                    canvas.toBlob(b => resolve(b), 'image/png');
                };
                img.onerror = () => resolve(null);
                img.src = URL.createObjectURL(blob);
            });
        } catch (e) {
            console.error('Image conversion failed:', e);
            return null;
        }
    };

    // Helper: Convert image URL to File object for Web Share API
    const urlToFile = async (url: string, index: number): Promise<File | null> => {
        try {
            const blob = await urlToClipboardBlob(url);
            if (!blob) return null;
            return new File([blob], `nexus_image_${index + 1}.png`, { type: 'image/png' });
        } catch (e) {
            return null;
        }
    };

    const handlePublish = async (platformId: string, tweetIndex = 0) => {
        if (!draft) return;
        setPublishStatus(prev => ({ ...prev, [platformId]: { platform: platformId, status: 'publishing' } }));

        // 1. Determine Content based on platform
        let text = '';
        const isTwitterThread = platformId === Platform.X && editableTweets.length > 1;

        switch (platformId) {
            case Platform.X:
                text = editableTweets[tweetIndex] || editableHeadline;
                break;
            case Platform.FACEBOOK: text = editableFacebook || editableHeadline; break;
            case Platform.INSTAGRAM: text = editableInstagram || editableFacebook; break;
            case Platform.TIKTOK: text = editableHeadline; break;
            case Platform.YOUTUBE: text = editableVideoScript; break;
        }

        // 6. Computar URL de Intención DE INMEDIATO (Síncrono para evitar Popup Blocker)
        let intentUrl = '';
        switch (platformId) {
            case Platform.X:
                // For threads: indicate which tweet this is
                const threadPrefix = isTwitterThread && tweetIndex > 0 ? `[${tweetIndex + 1}/${editableTweets.length}] ` : '';
                const tweetText = threadPrefix + text;
                intentUrl = `https://x.com/intent/post?text=${encodeURIComponent(tweetText)}`;
                break;
            case Platform.FACEBOOK:
                intentUrl = `https://www.facebook.com/sharer/sharer.php?quote=${encodeURIComponent(text)}`;
                break;
            case Platform.INSTAGRAM:
                intentUrl = 'https://www.instagram.com/';
                break;
            case Platform.TIKTOK:
                intentUrl = 'https://www.tiktok.com/upload';
                break;
            case Platform.YOUTUBE:
                intentUrl = 'https://studio.youtube.com/';
                break;
            default:
                intentUrl = '';
        }

        // ABRIR VENTANA DE MANERA SÍNCRONA (Solo se preparará si no usamos el virtual)
        let popupWindow: Window | null = null;

        // 2. Identify Media (only for first tweet or non-thread)
        const mediaUrls = (tweetIndex === 0) ? selectedImages : [];
        const isVideo = !!videoUrl;

        // 3. OMNI VIRTUAL BROWSER - The ultimate automation requested by the user
        // 3. OMNI RPA PUBLISHING (Active) - Pre-filled text & Platform-aware Image Paste
        let usedRPA = false;
        if (platformId === Platform.X || platformId === Platform.FACEBOOK) {
            try {
                addLog('INFO', `Publicando en ${platformId} con texto pre-cargado y pegado RPA...`, 'SYSTEM');
                
                const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
                const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
                const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

                // A. AWAIT prepare-media para garantizar que TODAS las imágenes estén listas
                if (mediaUrls && mediaUrls.length > 0) {
                    await fetch(`${API_BASE}/browser/prepare-media`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mediaUrls })
                    });
                    addLog('INFO', `✓ ${mediaUrls.length} imagen(es) listas en servidor.`, 'SYSTEM');
                }

                // B. Abrir pestaña DESPUÉS de que las imágenes están descargadas
                const finalUrl = intentUrl || (platformId === Platform.X ? 'https://x.com/compose/post' : 'https://facebook.com');
                window.open(finalUrl, '_blank');
                setShowRemoteBrowser(true);

                // C. RPA con 3s fijos — la página carga mientras esperábamos prepare-media
                const rpaPlatform = platformId === Platform.X ? 'x' : 'facebook';
                setTimeout(() => {
                    handleRemotePaste(rpaPlatform);
                }, 3000); 

                usedRPA = true;
            } catch (e: any) {
                console.warn('RPA Publishing failed:', e.message);
            }
        }

        // 4. TRADITIONAL FALLBACK (Solo si no usamos RPA)
        if (!usedRPA && intentUrl) {
            window.open(intentUrl, '_blank');
        }
        // SPECIAL: YouTube -> Update Web Article with Embed placeholder
        if (platformId === Platform.YOUTUBE) {
            const embedHtml = `\n\n<!-- VIDEO YOUTUBE -->\n<div class="video-container" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;">\n  <iframe style="position:absolute;top:0;left:0;width:100%;height:100%;" src="https://www.youtube.com/embed/VIDEO_ID_AQUI" title="${editableHeadline}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>\n</div>`;
            setEditableArticle(prev => prev + embedHtml);
            addLog('SUCCESS', 'Código Embed de YouTube añadido al final del artículo.', 'SYSTEM');
        }

        setPublishStatus(prev => ({ ...prev, [platformId]: { platform: platformId, status: 'success' } }));

        // PERSISTENCE: Save the post to backend memory
        try {
            await savePost({
                profileId: config.profileId || 'default',
                platform: platformId,
                content: text,
                mediaUrl: mediaUrls[0] || videoUrl || undefined
            });
            addLog('SUCCESS', `Post archivado en memoria persistente (${platformId}).`, 'SYSTEM');
        } catch (e) {
            console.error('Failed to save post to history:', e);
        }

        // ARCHIVE: Update the full content package with current media and platform
        try {
            if (archiveId) {
                await updateArchive(archiveId, {
                    media: {
                        images: selectedImages,
                        videoUrl: videoUrl || undefined,
                    },
                    status: 'published',
                });
            } else {
                // No prior archive exists, create one now
                await handleSaveToArchive(platformId, 'published');
            }
        } catch (e) {
            console.error('Archive update error:', e);
        }

        // 7. For Twitter threads, offer to continue
        if (isTwitterThread && tweetIndex < editableTweets.length - 1) {
            // We'll handle this in the UI with a "Next Tweet" button
        }
    };

    // State for thread publishing
    const [currentTweetIndex, setCurrentTweetIndex] = useState(0);

    const handlePublishAll = async () => {
        // We iterate through major platforms. 
        // Note: Browsers block multiple popups. This is "best effort".
        const platforms = [Platform.X, Platform.FACEBOOK]; // Limit to avoid chaos

        for (const p of platforms) {
            await handlePublish(p);
            // Wait for user to potentially interact or browser to breathe
            await new Promise(r => setTimeout(r, 2000));
        }
    };



    const STEPS = [
        { num: 1, label: 'REDACCIÓN', icon: FileText },
        { num: 2, label: 'MULTIMEDIA', icon: ImageIcon },
        { num: 3, label: 'PUBLICACIÓN', icon: Rocket },
    ];

    return (
        <div className="h-full flex bg-gray-50 text-slate-800">
            {/* SIDEBAR - QUEUE */}
            <div className="w-56 border-r border-gray-200 bg-white flex flex-col shrink-0">
                <div className="p-3 border-b border-gray-100">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1">
                            <PenTool className="w-3 h-3" /> Cola ({queue.length})
                        </span>
                        {queue.length > 0 && <button onClick={clearQueue} className="p-1 hover:bg-red-50 text-red-400 rounded"><Trash2 className="w-3 h-3" /></button>}
                    </div>
                    <button onClick={() => setShowManualCreate(true)} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-slate-900 text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 transition-colors">
                        <Plus className="w-3 h-3" /> Nueva noticia
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                    {queue.map(item => (
                        <div key={item.id} onClick={() => { setSelected(item); setDraft(null); setCurrentStep(1); }}
                            className={`p-3 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${selected?.id === item.id ? 'bg-blue-50 border-l-2 border-l-blue-500' : ''}`}>
                            <div className="text-[9px] text-gray-400 mb-1">{item.source}</div>
                            <div className="text-xs font-medium text-gray-700 line-clamp-2">{item.headline}</div>
                        </div>
                    ))}
                </div>
            </div>

            {/* MAIN CONTENT */}
            <div className="flex-1 overflow-y-auto p-6">
                {showManualCreate && (
                    <div className="fixed inset-0 bg-white backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-300">
                        <div className="bg-white rounded-xl border border-gray-200 w-full max-w-lg p-6 shadow-lg">
                            <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-blue-500 to-purple-500"></div>
                            
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-xl font-black text-slate-800 flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-green-600" /> CREAR NOTICIA DESDE CERO
                                </h2>
                                <button onClick={() => setShowManualCreate(false)} className="text-gray-400 hover:text-slate-800 transition-colors">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-2">Tema o Titular Sugerido</label>
                                    <input 
                                        value={manualHeadline} 
                                        onChange={e => setManualHeadline(e.target.value)} 
                                        placeholder="Ej: Inseguridad en Durán..." 
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-slate-800 focus:border-green-400 outline-none transition-all text-sm font-medium" 
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">Breve Contexto (Opcional)</label>
                                    <p className="text-[9px] text-gray-500 mb-2 italic">Si dejas esto en blanco, la IA lo desarrollará por ti.</p>
                                    <textarea 
                                        value={manualSnippet} 
                                        onChange={e => setManualSnippet(e.target.value)} 
                                        placeholder="Danos algunos puntos clave..." 
                                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-slate-800 focus:border-green-400 outline-none transition-all h-24 text-sm resize-none" 
                                    />
                                </div>

                                <button
                                    onClick={handleRefineManual}
                                    disabled={isRefiningManual || (!manualHeadline.trim() && !manualSnippet.trim())}
                                    className="w-full py-3 bg-violet-100 hover:bg-violet-200 border border-violet-200 text-violet-700 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40"
                                >
                                    {isRefiningManual ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                    REFINAR TEMA CON IA
                                </button>
                            </div>

                            <div className="flex gap-3 mt-8">
                                <button 
                                    onClick={() => setShowManualCreate(false)} 
                                    className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all"
                                >
                                    CANCELAR
                                </button>
                                <button 
                                    onClick={handleCreateManual} 
                                    disabled={!manualHeadline.trim()}
                                    className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-slate-900 rounded-xl font-bold shadow-lg shadow-gray-200 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                                >
                                    <CheckCircle2 className="w-4 h-4" /> LISTO PARA GENERAR
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {!selected ? (
                    <div className="h-full flex flex-col items-center justify-center text-gray-300">
                        <Sparkles className="w-12 h-12 mb-3 opacity-40" />
                        <p className="text-sm text-gray-400">Selecciona una noticia de la cola</p>
                    </div>
                ) : (
                    <div className="max-w-5xl mx-auto">
                        {/* WIZARD HEADER — minimal stepper */}
                        <div className="mb-6 flex items-center justify-between bg-white border border-gray-200 rounded-xl p-3 shadow-sm">
                            {STEPS.map((step, i) => (
                                <React.Fragment key={step.num}>
                                    <div
                                        className={`flex items-center gap-2 cursor-pointer transition-all ${currentStep >= step.num ? 'text-slate-800' : 'text-gray-300'} ${!(draft || step.num === 1) ? 'opacity-30 cursor-not-allowed' : ''}`}
                                        onClick={() => { if (draft || step.num === 1) setCurrentStep(step.num as Step); }}
                                    >
                                        <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                                            currentStep > step.num ? 'bg-green-500 text-slate-900' :
                                            currentStep === step.num ? 'bg-blue-600 text-slate-900' :
                                            'bg-gray-100 text-gray-400'
                                        }`}>
                                            {currentStep > step.num ? <Check className="w-3 h-3" /> : step.num}
                                        </div>
                                        <span className="font-semibold text-sm">{step.label}</span>
                                    </div>
                                    {i < STEPS.length - 1 && <div className={`flex-1 h-px mx-4 ${currentStep > step.num ? 'bg-green-400' : 'bg-gray-200'}`} />}
                                </React.Fragment>
                            ))}
                        </div>

                        {/* STEP 1: REDACTION - REDESIGNED */}
                        {currentStep === 1 && (
                            <div className="animate-in fade-in duration-300 space-y-6">
                                {!draft ? (
                                    <div className="text-center py-10">
                                        <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-600 rounded-xl mb-5">
                                            <Wand2 className="w-7 h-7 text-slate-900" />
                                        </div>
                                        <h2 className="text-2xl font-bold text-slate-800 mb-1">Crear Contenido con IA</h2>
                                        <p className="text-gray-400 mb-8 max-w-md mx-auto text-sm">
                                            Genera titular, artículo, hilo de Twitter, post de Facebook y guion de video.
                                        </p>
                                        <div className="max-w-xl mx-auto mb-8 bg-white border border-gray-200 p-5 rounded-xl shadow-sm">
                                            <div className="flex flex-col gap-3">
                                                <div className="text-left">
                                                    <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest block mb-2">Tema</label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            value={editableHeadline}
                                                            onChange={e => setEditableHeadline(e.target.value)}
                                                            placeholder="Ej: La crisis de seguridad en Ecuador..."
                                                            className="flex-1 bg-gray-50 border border-gray-200 rounded-lg px-4 py-2.5 text-slate-800 focus:border-black outline-none transition-all text-sm"
                                                        />
                                                        <button
                                                            onClick={async () => {
                                                                if (!editableHeadline.trim()) return;
                                                                setGenerating(true);
                                                                const result = await refineManualTopic(editableHeadline, config);
                                                                if (result) {
                                                                    setEditableHeadline(result.headline);
                                                                    setEditableArticle(result.snippet);
                                                                    addLog('SUCCESS', 'Tema refinado con IA.', 'BRAIN');
                                                                }
                                                                setGenerating(false);
                                                            }}
                                                            disabled={generating || !editableHeadline.trim()}
                                                            className="px-4 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded-lg text-gray-700 transition-all flex items-center gap-1.5 disabled:opacity-40"
                                                            title="Refinar con IA"
                                                        >
                                                            {generating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                                                            <span className="text-xs font-semibold">Refinar</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={handleGenerate}
                                            disabled={generating || !editableHeadline.trim()}
                                            className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-slate-900 font-semibold rounded-xl transition-all flex items-center gap-2 mx-auto disabled:opacity-40"
                                        >
                                            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                                            {generating ? 'Generando...' : 'Generar todo ahora'}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Titular */}
                                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
                                            <div className="flex gap-4">
                                                <div className="flex-1">
                                                    <div className="flex justify-between items-center mb-2">
                                                        <label className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
                                                            <FileText className="w-3.5 h-3.5" /> Titular
                                                        </label>
                                                        {selected?.url && (
                                                            <a href={selected.url} target="_blank" rel="noopener noreferrer" className="text-[10px] text-blue-500 hover:underline flex items-center gap-1">
                                                                <ExternalLink className="w-3 h-3" /> Fuente
                                                            </a>
                                                        )}
                                                    </div>
                                                    <input
                                                        value={editableHeadline}
                                                        onChange={e => setEditableHeadline(e.target.value)}
                                                        className="w-full bg-white border-2 border-gray-200 hover:border-emerald-600 focus:border-green-400 rounded-xl p-4 text-2xl font-black text-slate-900 shadow-inner outline-none transition-all"
                                                    />
                                                </div>
                                                <div className="w-80">
                                                    <div className="bg-purple-900/30 border border-purple-800/50 rounded-xl p-4 h-full">
                                                        <div className="flex items-center gap-2 mb-3 text-purple-400 text-xs font-bold">
                                                            <Sparkles className="w-4 h-4" /> REFINAR CON IA
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <input
                                                                value={feedback}
                                                                onChange={e => setFeedback(e.target.value)}
                                                                placeholder="Ej: Más corto, más serio..."
                                                                className="flex-1 bg-gray-50 border border-purple-700 rounded-lg px-3 py-2 text-sm focus:border-purple-500 outline-none"
                                                                onKeyDown={e => e.key === 'Enter' && handleRefine()}
                                                            />
                                                            <button
                                                                onClick={handleRefine}
                                                                disabled={refining}
                                                                className="px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:bg-slate-700 text-slate-900 rounded-lg font-bold flex items-center gap-1 transition-colors"
                                                            >
                                                                {refining ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Content Grid */}
                                        <div className="grid grid-cols-5 gap-6">
                                            {/* Article - Takes 3 columns */}
                                            <div className="col-span-3 bg-gray-50 border border-gray-200 rounded-xl p-5">
                                                <div className="flex justify-between items-center mb-3">
                                                    <label className="text-sm font-bold text-blue-400 flex items-center gap-2">
                                                        <Globe className="w-4 h-4" /> ARTÍCULO WEB
                                                    </label>
                                                    <button
                                                        onClick={() => handleCopy(editableArticle, 'art')}
                                                        className="text-xs text-gray-400 hover:text-gray-800 px-3 py-1 rounded-lg hover:bg-gray-100 flex items-center gap-1 transition-colors"
                                                    >
                                                        <Copy className="w-3 h-3" /> Copiar
                                                    </button>
                                                </div>
                                                <textarea
                                                    value={editableArticle}
                                                    onChange={e => setEditableArticle(e.target.value)}
                                                    className="w-full h-80 bg-white border border-gray-200 rounded-xl p-4 text-sm font-serif leading-relaxed text-gray-700 resize-none focus:border-black outline-none"
                                                />
                                            </div>

                                            {/* Social Content - Takes 2 columns */}
                                            <div className="col-span-2 space-y-4">
                                                {/* Twitter Thread */}
                                                <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
                                                    <div className="flex justify-between items-center mb-3">
                                                        <label className="text-sm font-bold text-sky-400 flex items-center gap-2">
                                                            <Twitter className="w-4 h-4" /> HILO DE TWITTER ({editableTweets.length} tweets)
                                                        </label>
                                                        <button
                                                            onClick={() => setEditableTweets([...editableTweets, ''])}
                                                            className="text-[10px] text-sky-400 hover:text-sky-300 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 flex items-center gap-1"
                                                        >
                                                            <Plus className="w-3 h-3" /> Añadir
                                                        </button>
                                                    </div>
                                                    <div className="space-y-2 max-h-40 overflow-y-auto pr-2">
                                                        {editableTweets.map((t, i) => (
                                                            <div key={i} className="flex gap-2 group">
                                                                <div className="w-6 h-6 bg-sky-600 text-slate-900 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 shadow-lg">
                                                                    {i + 1}
                                                                </div>
                                                                <textarea
                                                                    value={t}
                                                                    onChange={e => { const n = [...editableTweets]; n[i] = e.target.value; setEditableTweets(n) }}
                                                                    className="flex-1 bg-white border border-gray-200 rounded-lg p-2 text-xs resize-none focus:border-sky-500 outline-none"
                                                                    rows={2}
                                                                />
                                                                {editableTweets.length > 1 && (
                                                                    <button
                                                                        onClick={() => setEditableTweets(prev => prev.filter((_, idx) => idx !== i))}
                                                                        className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 p-1 transition-opacity"
                                                                    >
                                                                        <Trash2 className="w-3 h-3" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="text-[10px] text-gray-400 mt-2">{editableTweets[0]?.length || 0}/280 caracteres en tweet 1</div>
                                                </div>

                                                {/* Facebook e Instagram */}
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
                                                        <label className="text-sm font-bold text-blue-500 mb-3 flex items-center gap-2">
                                                            <Facebook className="w-4 h-4" /> FACEBOOK
                                                        </label>
                                                        <textarea
                                                            value={editableFacebook}
                                                            onChange={e => setEditableFacebook(e.target.value)}
                                                            className="w-full h-32 bg-white border border-gray-200 rounded-xl p-3 text-xs resize-none focus:border-black outline-none"
                                                            placeholder="Copy para Facebook..."
                                                        />
                                                    </div>
                                                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
                                                        <label className="text-sm font-bold text-pink-500 mb-3 flex items-center gap-2">
                                                            <Instagram className="w-4 h-4" /> INSTAGRAM
                                                        </label>
                                                        <textarea
                                                            value={editableInstagram}
                                                            onChange={e => setEditableInstagram(e.target.value)}
                                                            className="w-full h-32 bg-white border border-gray-200 rounded-xl p-3 text-xs resize-none focus:border-pink-500 outline-none"
                                                            placeholder="Copy para Instagram..."
                                                        />
                                                    </div>
                                                </div>

                                                {/* Video Script */}
                                                <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
                                                    <label className="text-sm font-bold text-pink-400 mb-3 flex items-center gap-2">
                                                        <Video className="w-4 h-4" /> GUION DE VIDEO (TTS)
                                                    </label>
                                                    <textarea
                                                        value={editableVideoScript}
                                                        onChange={e => setEditableVideoScript(e.target.value)}
                                                        className="w-full bg-white border border-gray-200 rounded-xl p-3 text-xs resize-none focus:border-pink-500 outline-none"
                                                        rows={3}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* STEP 2: STUDIO MULTIMEDIA (Unified) */}
                        {currentStep === 2 && (
                            <div className="animate-in fade-in duration-500 h-[calc(100vh-200px)] flex flex-col min-h-0">

                                {/* Top Bar: Context & Actions */}
                                <div className="flex items-center justify-between mb-6 bg-gray-50 p-4 rounded-xl border border-gray-200">
                                    <div>
                                        <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                                            <ImageIcon className="w-5 h-5 text-purple-400" /> Estudio Multimedia
                                        </h2>
                                        <p className="text-sm text-gray-500">Selecciona hasta 3 imágenes para tu publicación.</p>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <div className="text-right">
                                            <div className="text-xs font-bold text-gray-400 uppercase">Seleccionadas</div>
                                            <div className={`text-xl font-black ${selectedImages.length > 0 ? 'text-green-600' : 'text-gray-500'}`}>
                                                {selectedImages.length} / 3
                                            </div>
                                        </div>
                                        {selectedImages.length > 0 && (
                                            <button onClick={() => setSelectedImages([])} className="text-xs text-red-400 hover:text-red-300 underline">
                                                Limpiar
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-12 gap-6 flex-1 min-h-0">

                                    {/* LEFT: Discovery & Search (Propose) */}
                                    <div className="col-span-5 flex flex-col gap-4 min-h-0">
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex-1 flex flex-col min-h-0">
                                            <div className="flex flex-col gap-3 mb-4">
                                                <div className="flex items-center justify-between">
                                                    <h3 className="font-bold text-blue-400 text-sm flex items-center gap-2">
                                                        <Globe className="w-4 h-4" /> BÚSQUEDA WEB REAL
                                                    </h3>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="file"
                                                            ref={fileInputRef}
                                                            onChange={handleFileUpload}
                                                            className="hidden"
                                                            accept="image/*,video/*"
                                                            multiple
                                                        />
                                                        <button
                                                            onClick={() => fileInputRef.current?.click()}
                                                            className="px-3 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs rounded border border-gray-200 flex items-center gap-1"
                                                        >
                                                            <Plus className="w-3 h-3" /> Subir
                                                        </button>
                                                    </div>
                                                </div>

                                                {/* Search Bar */}
                                                <div className="flex gap-2">
                                                    <div className="relative flex-1">
                                                        <input
                                                            type="text"
                                                            value={manualSearchQuery}
                                                            onChange={(e) => setManualSearchQuery(e.target.value)}
                                                            onKeyDown={(e) => e.key === 'Enter' && handleRealSearch()}
                                                            placeholder="Ej: TC Televisión logo, Correa, Asamblea..."
                                                            className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-3 pr-8 py-2 text-xs text-slate-800 focus:border-black outline-none"
                                                        />
                                                        {manualSearchQuery && (
                                                            <button onClick={() => setManualSearchQuery('')} className="absolute right-2 top-2 text-gray-400 hover:text-gray-800">
                                                                <X className="w-3 h-3" />
                                                            </button>
                                                        )}
                                                    </div>
                                                    <button
                                                        onClick={handleRealSearch}
                                                        disabled={isSearching || !manualSearchQuery}
                                                        className="px-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:bg-gray-100 text-slate-900 rounded-lg flex items-center justify-center"
                                                    >
                                                        {isSearching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Results Grid */}
                                            <div className="grid grid-cols-2 gap-3 overflow-y-auto pr-2 custom-scrollbar flex-1 min-h-0">
                                                {mediaCandidates.length === 0 && (
                                                    <div className="col-span-2 py-10 text-center text-gray-500 text-xs">
                                                        No se encontraron imágenes automáticas.
                                                    </div>
                                                )}
                                                {mediaCandidates.map((url, i) => {
                                                    const isSelected = selectedImages.includes(url);
                                                    return (
                                                        <div key={i} onClick={() => toggleImageSelection(url)} className={`relative group aspect-video rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${isSelected ? 'border-green-400 ring-2 ring-emerald-500/20' : 'border-gray-200 hover:border-gray-300'}`}>
                                                            <img src={url} className="w-full h-full object-cover" />
                                                            <div className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center shadow-lg transition-all ${isSelected ? 'bg-gray-800 scale-100' : 'bg-gray-50 scale-0 group-hover:scale-100'}`}>
                                                                {isSelected && <CheckCircle2 className="w-4 h-4 text-slate-900" />}
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    </div>

                                    {/* CENTER: Gen AI (Gemini) */}
                                    <div className="col-span-4 flex flex-col gap-4 min-h-0">
                                        <div className="bg-gradient-to-b from-purple-900/20 to-slate-900 border border-purple-500/30 rounded-xl p-4 flex-1 flex flex-col min-h-0">
                                            <h3 className="font-bold text-purple-400 text-sm flex items-center gap-2 mb-4">
                                                <Sparkles className="w-4 h-4" /> GENERAR CON GEMINI
                                            </h3>

                                            <div className="flex-1 overflow-y-auto mb-4 custom-scrollbar min-h-0">
                                                {generatedCandidates.length > 0 ? (
                                                    <div className="grid grid-cols-1 gap-3">
                                                        {generatedCandidates.map((url, i) => {
                                                            const isSelected = selectedImages.includes(url);
                                                            return (
                                                                <div key={`gen-${i}`} onClick={() => toggleImageSelection(url)} className={`relative aspect-video rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${isSelected ? 'border-green-400 ring-2 ring-emerald-500/20' : 'border-purple-900/50 hover:border-purple-500'}`}>
                                                                    <img src={url} className="w-full h-full object-cover" />
                                                                    <div className="absolute inset-x-0 bottom-0 bg-gray-50 p-2 text-[10px] text-slate-900 truncate">
                                                                        Generada por IA
                                                                    </div>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                ) : (
                                                    <div className="h-full flex flex-col items-center justify-center text-center p-4">
                                                        <div className="w-16 h-16 bg-purple-900/20 rounded-full flex items-center justify-center mb-3">
                                                            <Wand2 className="w-8 h-8 text-purple-500/50" />
                                                        </div>
                                                        <p className="text-gray-400 text-xs">Describe la imagen que quieres y la IA la creará.</p>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Prompt Input */}
                                            <div className="space-y-3">
                                                <textarea
                                                    value={imagePrompt}
                                                    onChange={e => setImagePrompt(e.target.value)}
                                                    placeholder="Ej: Periodistas en una sala de guerra futurista, estilo cyberpunk, luces neón azules..."
                                                    className="w-full bg-gray-50 border border-purple-900/50 rounded-lg p-3 text-xs text-slate-800 resize-none focus:border-purple-500 outline-none"
                                                    rows={3}
                                                />
                                                <button
                                                    onClick={handleGenerateImage}
                                                    disabled={isGeneratingImage || !imagePrompt}
                                                    className="w-full py-3 bg-violet-600 hover:bg-violet-500 disabled:bg-gray-100 disabled:text-gray-400 text-slate-900 font-bold rounded-lg shadow-lg shadow-purple-900/20 flex items-center justify-center gap-2 transition-all"
                                                >
                                                    {isGeneratingImage ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                                    {isGeneratingImage ? 'CREANDO...' : 'GENERAR IMÁGENES'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* RIGHT: Video & Final Selection */}
                                    <div className="col-span-3 flex flex-col gap-4 min-h-0">
                                        {/* Create Video Box */}
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                                            <h3 className="font-bold text-pink-400 text-sm flex items-center gap-2 mb-3">
                                                <Film className="w-4 h-4" /> ESTUDIO DE VIDEO
                                            </h3>
                                            <p className="text-[10px] text-gray-500 mb-3">
                                                Convierte tus noticias en Reels/TikToks virales con IA.
                                            </p>

                                            <button
                                                onClick={() => setShowVideoEditor(true)}
                                                className="w-full py-6 border-2 border-dashed border-gray-200 hover:border-pink-500 hover:bg-pink-900/10 rounded-xl flex flex-col items-center justify-center gap-2 transition-all group"
                                            >
                                                <div className="w-12 h-12 bg-pink-600 rounded-full flex items-center justify-center shadow-lg shadow-pink-900/50 group-hover:scale-110 transition-transform">
                                                    <Video className="w-6 h-6 text-slate-900" />
                                                </div>
                                                <span className="text-xs font-bold text-slate-900 group-hover:text-pink-400">ABRIR EDITOR DE VIDEO</span>
                                            </button>
                                            {videoUrl && (
                                                <div className="mt-3 text-center">
                                                    <span className="text-[10px] text-green-600 px-2 py-1 bg-emerald-900/30 rounded border border-emerald-900">✓ Video Renderizado</span>
                                                </div>
                                            )}
                                        </div>

                                        {/* Selection Summary */}
                                        <div className="flex-1 bg-white rounded-xl p-4 border border-gray-100 min-h-0 overflow-hidden flex flex-col">
                                            <h3 className="font-bold text-gray-500 text-[10px] uppercase mb-3">Tu Selección ({selectedImages.length})</h3>
                                            <div className="space-y-2 overflow-y-auto pr-1 custom-scrollbar min-h-0">
                                                {selectedImages.map((url, i) => (
                                                    <div key={i} className="flex gap-2 items-center bg-gray-50 p-2 rounded border border-gray-200">
                                                        <img src={url} className="w-10 h-10 object-cover rounded" />
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-[10px] text-gray-700 truncate">Imagen {i + 1}</div>
                                                        </div>
                                                        <button onClick={() => toggleImageSelection(url)} className="text-red-500 hover:text-red-400">
                                                            <Trash2 className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                ))}
                                                {selectedImages.length === 0 && (
                                                    <p className="text-[10px] text-gray-500 italic text-center py-4">
                                                        Selecciona imágenes de la búsqueda o genera nuevas.
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* STEP 3: PUBLISH - PREVIEW CENTER */}
                        {currentStep === 3 && (
                            <div className="animate-in fade-in  duration-500 space-y-6 h-[calc(100vh-200px)] flex flex-col">

                                <div className="text-center shrink-0">
                                    <h2 className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-blue-500 to-purple-500">
                                        CENTRO DE DIFUSIÓN
                                    </h2>
                                    <p className="text-gray-400 text-sm mt-1">Revisa cómo se verá tu noticia en cada red y publica.</p>
                                </div>

                                {/* TABS HEADER */}
                                <div className="flex justify-center gap-2 border-b border-gray-200 pb-1 shrink-0">
                                    {PUBLISH_PLATFORMS.map(p => (
                                        <button
                                            key={p.id}
                                            onClick={() => setActivePreviewTab(p.id)}
                                            className={`px-6 py-3 rounded-t-xl font-bold flex items-center gap-2 transition-all ${activePreviewTab === p.id
                                                ? `bg-gray-50 text-slate-800 border-t border-x ${p.color.replace('bg-', 'border-')}`
                                                : 'text-gray-400 hover:text-gray-700 hover:bg-gray-50'}`}
                                        >
                                            <p.icon className={`w-4 h-4 ${activePreviewTab === p.id ? '' : 'grayscale opacity-50'}`} />
                                            {p.name.toUpperCase()}
                                        </button>
                                    ))}
                                </div>

                                {/* PREVIEW CONTENT AREA */}
                                <div className="flex-1 bg-gray-50 border border-gray-200 rounded-b-xl rounded-tr-xl p-8 overflow-y-auto flex gap-8">

                                    {/* PREVIEW PANEL: WORDPRESS = article, others = phone mockup */}
                                    {activePreviewTab === 'WORDPRESS' ? (
                                        // ── WORDPRESS ARTICLE PREVIEW ──
                                        <div className="flex-1 overflow-y-auto">
                                            <div className="max-w-2xl mx-auto bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                                                {/* Blog header bar */}
                                                <div className="h-10 bg-gray-900 flex items-center px-4 gap-2">
                                                    <div className="flex gap-1.5">
                                                        <span className="w-3 h-3 rounded-full bg-red-500"></span>
                                                        <span className="w-3 h-3 rounded-full bg-yellow-400"></span>
                                                        <span className="w-3 h-3 rounded-full bg-green-500"></span>
                                                    </div>
                                                    <div className="flex-1 mx-3 bg-gray-700 rounded text-[10px] text-gray-400 px-3 py-1 truncate">
                                                        {wpConfig.siteUrl || 'https://tu-sitio.com'}/{editableHeadline.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0,40)}
                                                    </div>
                                                </div>
                                                {/* Site header strip */}
                                                <div className="bg-blue-700 px-6 py-3 flex items-center gap-3">
                                                    <Newspaper className="w-5 h-5 text-white opacity-80" />
                                                    <span className="text-white font-bold text-sm tracking-wide">{wpSiteName || wpConfig.siteUrl || 'La Luz de América'}</span>
                                                </div>
                                                {/* Featured image */}
                                                {selectedImages[0] ? (
                                                    <img src={selectedImages[0]} className="w-full aspect-video object-cover" />
                                                ) : (
                                                    <div className="w-full aspect-video bg-gradient-to-br from-blue-50 to-gray-100 flex items-center justify-center">
                                                        <ImageIcon className="w-12 h-12 text-gray-300" />
                                                    </div>
                                                )}
                                                {/* Article body */}
                                                <div className="p-6">
                                                    {/* Category pills */}
                                                    {wpSelectedCategories.length > 0 && (
                                                        <div className="flex gap-2 mb-3">
                                                            {wpSelectedCategories.map(id => {
                                                                const cat = wpCategories.find(c => c.id === id);
                                                                return cat ? (
                                                                    <span key={id} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded uppercase tracking-wider">{cat.name}</span>
                                                                ) : null;
                                                            })}
                                                        </div>
                                                    )}
                                                    <h1 className="text-2xl font-black text-gray-900 leading-tight mb-3">{editableHeadline || 'Sin titular'}</h1>
                                                    <div className="flex items-center gap-3 text-[11px] text-gray-400 mb-5 pb-4 border-b border-gray-100">
                                                        <span>Por <strong className="text-gray-600">{config.orgName || 'Redacción'}</strong></span>
                                                        <span>•</span>
                                                        <span>{new Date().toLocaleDateString('es-ES', {day:'numeric', month:'long', year:'numeric'})}</span>
                                                        <span className={`ml-auto px-2 py-0.5 rounded text-[9px] font-bold uppercase ${ wpPublishStatus === 'publish' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                                                            {wpPublishStatus === 'publish' ? 'Publicado' : 'Borrador'}
                                                        </span>
                                                    </div>
                                                    {/* Render HTML safely */}
                                                    <div
                                                        className="prose prose-sm max-w-none text-gray-700 leading-relaxed"
                                                        style={{ fontSize: '14px' }}
                                                        dangerouslySetInnerHTML={{ __html: editableArticle || '<p class="text-gray-400 italic">Genera el artículo en el Paso 1 para ver la vista previa aquí.</p>' }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        // ── SOCIAL PHONE MOCKUP ──
                                        <div className="flex-1 flex justify-center items-start">
                                            <div className="w-[380px] bg-white border-4 border-gray-200 rounded-[30px] overflow-hidden shadow-md relative">
                                                <div className="h-6 bg-gray-900 flex justify-between items-center px-4 text-[10px] text-white font-bold">
                                                    <span>9:41</span>
                                                    <div className="flex gap-1">
                                                        <span className="w-3 h-3 bg-white rounded-full opacity-20"></span>
                                                        <span className="w-3 h-3 bg-white rounded-full opacity-20"></span>
                                                    </div>
                                                </div>
                                                <div className={`h-12 flex items-center px-4 border-b border-gray-200 ${
                                                    activePreviewTab === Platform.FACEBOOK ? 'bg-[#1877F2]' :
                                                    activePreviewTab === Platform.X ? 'bg-black' :
                                                    activePreviewTab === Platform.INSTAGRAM ? 'bg-white' :
                                                    'bg-black'
                                                }`}>
                                                    <span className={`font-bold text-sm ${
                                                        activePreviewTab === Platform.INSTAGRAM ? 'text-black' : 'text-white'
                                                    }`}>
                                                        {PUBLISH_PLATFORMS.find(p => p.id === activePreviewTab)?.name}
                                                    </span>
                                                </div>
                                                <div className="bg-white min-h-[500px] text-black">
                                                    {activePreviewTab === Platform.X && (
                                                        <div className="bg-black min-h-full p-4 text-white">
                                                            {editableTweets.map((tweet, idx) => (
                                                                <div key={idx} className={`flex gap-3 relative ${idx > 0 ? 'mt-4 pt-4 border-t border-gray-800' : ''}`}>
                                                                    <div className="flex flex-col items-center shrink-0">
                                                                        <div className="w-10 h-10 bg-gray-700 rounded-full flex items-center justify-center font-bold text-sm">{idx + 1}</div>
                                                                        {idx < editableTweets.length - 1 && <div className="w-0.5 bg-gray-700 flex-1 my-1"></div>}
                                                                    </div>
                                                                    <div className="flex-1 pb-2">
                                                                        <div className="font-bold text-sm">Nexus News <span className="text-gray-500 font-normal">@nexus_ai · 1m</span></div>
                                                                        <p className="text-sm mt-1 whitespace-pre-wrap text-gray-200">{tweet}</p>
                                                                        {idx === 0 && selectedImages.length > 0 && (
                                                                            <div className="mt-3 rounded-xl overflow-hidden border border-gray-800 grid gap-1 grid-cols-2">
                                                                                {selectedImages.map((img, i) => (
                                                                                    <img key={i} src={img} className={`w-full h-full object-cover ${selectedImages.length === 1 ? 'col-span-2' : ''}`} />
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                    {activePreviewTab === Platform.FACEBOOK && (
                                                        <div className="bg-[#f0f2f5] min-h-full p-2">
                                                            <div className="bg-white rounded-lg shadow p-3">
                                                                <div className="flex gap-2 items-center mb-3">
                                                                    <div className="w-8 h-8 bg-blue-600 rounded-full"></div>
                                                                    <div>
                                                                        <div className="font-bold text-xs">Nexus News</div>
                                                                        <div className="text-[10px] text-gray-500">Justo ahora · 🌎</div>
                                                                    </div>
                                                                </div>
                                                                <p className="text-sm mb-3 whitespace-pre-wrap">{editableFacebook}</p>
                                                                {selectedImages.length > 0 && (
                                                                    <div className="grid grid-cols-2 gap-1">
                                                                        {selectedImages.map((img, i) => (<img key={i} src={img} className={`w-full object-cover ${selectedImages.length === 1 ? 'col-span-2 rounded' : ''}`} />))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                    {activePreviewTab === Platform.INSTAGRAM && (
                                                        <div className="bg-white min-h-full">
                                                            <div className="p-3 border-b flex items-center gap-2">
                                                                <div className="w-8 h-8 bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-500 rounded-full p-0.5"><div className="w-full h-full bg-white rounded-full"></div></div>
                                                                <div className="font-bold text-sm">nexus_news</div>
                                                            </div>
                                                            {selectedImages[0] ? (<img src={selectedImages[0]} className="w-full aspect-square object-cover" />) : (<div className="aspect-square bg-slate-100 flex items-center justify-center"><ImageIcon className="w-12 h-12 text-gray-300" /></div>)}
                                                            <div className="p-3">
                                                                <p className="text-sm"><span className="font-bold mr-2">nexus_news</span><span className="whitespace-pre-wrap text-gray-700">{editableInstagram}</span></p>
                                                            </div>
                                                        </div>
                                                    )}
                                                    {(activePreviewTab === Platform.TIKTOK || activePreviewTab === Platform.YOUTUBE) && (
                                                        <div className="bg-black min-h-full text-white p-4 flex flex-col justify-center items-center text-center">
                                                            <Film className="w-12 h-12 mx-auto mb-2 text-gray-600" />
                                                            <p className="text-xs text-gray-500">Para {activePreviewTab}, genera un video en el Paso 2.</p>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* ACTIONS COLUMN */}
                                    <div className="w-80 space-y-4">
                                        <div className="bg-white border border-gray-200 p-5 rounded-xl">
                                            <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
                                                <Send className="w-4 h-4 text-green-600" /> PUBLICAR EN {PUBLISH_PLATFORMS.find(p => p.id === activePreviewTab)?.name.toUpperCase()}
                                            </h3>

                                            {/* X - Thread Manager */}
                                            {activePreviewTab === Platform.X && (
                                                <div className="space-y-3">
                                                                                                            <div className="space-y-4">
                                                            <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-4">
                                                                <div className="flex items-center gap-2 mb-2">
                                                                    <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"/>
                                                                    <p className="text-xs font-bold text-blue-900 uppercase tracking-widest">
                                                                        AutoGUI Listo — {editableTweets.length} tweets
                                                                    </p>
                                                                </div>
                                                                <p className="text-xs text-blue-800 leading-relaxed">
                                                                    Se abrirá una nueva pestaña con tu cuenta. El sistema se encargará de soltar la imagen, dar clic en publicar, abrir "Responder" y pegar el resto del hilo de forma automatizada y rápida.
                                                                </p>
                                                                <p className="text-xs text-blue-800 font-black mt-2">
                                                                    ⚠️ ¡No toques el teclado o mouse durate el proceso!
                                                                </p>
                                                            </div>

                                                            <button
                                                                onClick={handlePublishTweet}
                                                                className="w-full py-4 rounded-xl font-black flex items-center justify-center gap-2 text-sm bg-blue-600 text-slate-900 shadow-lg hover:bg-blue-500 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                                                            >
                                                                🚀 LANZAR HILO AUTOMÁTICO EN X
                                                            </button>
                                                        </div>
                                                </div>
                                            )}


                                            {/* Facebook - RPA Auto */}
                                            {activePreviewTab === Platform.FACEBOOK && (
                                                <div className="space-y-3">
                                                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-500 space-y-1">
                                                        <p className="text-blue-400 font-bold">🤖 Método: RPA Automático</p>
                                                        <p>1. Abre Facebook en pestaña nueva</p>
                                                        <p>2. Espera 5s → imagen se pega vía hardware</p>
                                                        <p>3. Tú añades texto y publicas</p>
                                                    </div>
                                                    <button
                                                        onClick={() => handlePublish(Platform.FACEBOOK)}
                                                        disabled={publishStatus[Platform.FACEBOOK]?.status === 'success'}
                                                        className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition-all ${publishStatus[Platform.FACEBOOK]?.status === 'success' ? 'bg-green-50 text-green-600 border border-green-400' : 'bg-[#1877F2] text-slate-900 hover:bg-blue-700'}`}
                                                    >
                                                        {publishStatus[Platform.FACEBOOK]?.status === 'success' ? '✓ PUBLICADO EN FACEBOOK' : '🚀 PUBLICAR EN FACEBOOK (Auto)'}
                                                    </button>
                                                </div>
                                            )}

                                            {/* Instagram - Manual */}
                                            {activePreviewTab === Platform.INSTAGRAM && (
                                                <div className="space-y-3">
                                                    <div className="bg-gray-50 border border-amber-900/50 rounded-lg p-3 text-xs text-gray-500 space-y-1">
                                                        <p className="text-amber-400 font-bold">📋 Método: Semi-manual</p>
                                                        <p>1. Se copia imagen al portapapeles</p>
                                                        <p>2. Se abre Instagram.com</p>
                                                        <p>3. Tú creas el post y pegas (Ctrl+V)</p>
                                                    </div>
                                                    <button
                                                        onClick={() => handlePublish(Platform.INSTAGRAM)}
                                                        className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm bg-gradient-to-r from-purple-600 to-pink-600 text-slate-900 hover:from-purple-500 hover:to-pink-500 transition-all"
                                                    >
                                                        📸 ABRIR INSTAGRAM
                                                    </button>
                                                </div>
                                            )}

                                            {/* TikTok / YouTube - Manual */}
                                            {(activePreviewTab === Platform.TIKTOK || activePreviewTab === Platform.YOUTUBE) && (
                                                <div className="space-y-3">
                                                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-500 space-y-1">
                                                        <p className="text-gray-700 font-bold">📤 Método: Subida manual</p>
                                                        <p>Se abrirá la página de subida. Arrastra tu video o imagen.</p>
                                                    </div>
                                                    <button
                                                        onClick={() => handlePublish(activePreviewTab)}
                                                        className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm bg-gray-100 text-slate-900 hover:bg-gray-200 border border-gray-300 transition-all"
                                                    >
                                                        {activePreviewTab === Platform.YOUTUBE ? '▶️ ABRIR YOUTUBE STUDIO' : '🎵 ABRIR TIKTOK UPLOAD'}
                                                    </button>
                                                </div>
                                            )}

                                            {/* WORDPRESS - Direct API */}
                                            {activePreviewTab === 'WORDPRESS' && (
                                                <div className="space-y-3">
                                                    {/* Connection status / config toggle */}
                                                    <div className={`flex items-center justify-between p-3 rounded-xl border text-xs font-bold ${wpConnected ? 'bg-blue-50 border-blue-200 text-blue-800' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>
                                                        <div className="flex items-center gap-2">
                                                            <div className={`w-2 h-2 rounded-full ${wpConnected ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
                                                            {wpConnected ? (
                                                                <span>{wpSiteName || wpConfig.siteUrl}</span>
                                                            ) : (
                                                                <span className="text-gray-400">Sin conectar</span>
                                                            )}
                                                        </div>
                                                        <button onClick={() => setWpShowConfig(v => !v)} className="text-[10px] underline text-gray-400 hover:text-gray-700">
                                                            {wpShowConfig ? 'Ocultar' : 'Configurar'}
                                                        </button>
                                                    </div>

                                                    {/* Config panel */}
                                                    {wpShowConfig && (
                                                        <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
                                                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Credenciales WordPress</p>
                                                            <input
                                                                value={wpConfig.siteUrl}
                                                                onChange={e => setWpConfig(c => ({...c, siteUrl: e.target.value}))}
                                                                placeholder="https://tu-sitio.com"
                                                                className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-blue-400"
                                                            />
                                                            <input
                                                                value={wpConfig.username}
                                                                onChange={e => setWpConfig(c => ({...c, username: e.target.value}))}
                                                                placeholder="Usuario WordPress"
                                                                className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-blue-400"
                                                            />
                                                            <input
                                                                type="password"
                                                                value={wpConfig.appPassword}
                                                                onChange={e => setWpConfig(c => ({...c, appPassword: e.target.value}))}
                                                                placeholder="Application Password (wp-admin → Seguridad)"
                                                                className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:border-blue-400"
                                                            />
                                                            {wpError && (
                                                                <p className="text-[10px] text-red-500 bg-red-50 px-3 py-2 rounded-lg">{wpError}</p>
                                                            )}
                                                            <button
                                                                onClick={handleWpTest}
                                                                disabled={wpTesting}
                                                                className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-all"
                                                            >
                                                                {wpTesting ? <><Loader2 className="w-3 h-3 animate-spin" /> Verificando...</> : '🔌 CONECTAR Y VERIFICAR'}
                                                            </button>
                                                        </div>
                                                    )}

                                                    {/* Categories */}
                                                    {wpConnected && wpCategories.length > 0 && (
                                                        <div>
                                                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Categoría</p>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {wpCategories.slice(0, 12).map(cat => (
                                                                    <button
                                                                        key={cat.id}
                                                                        onClick={() => setWpSelectedCategories(prev =>
                                                                            prev.includes(cat.id) ? prev.filter(id => id !== cat.id) : [...prev, cat.id]
                                                                        )}
                                                                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all ${
                                                                            wpSelectedCategories.includes(cat.id)
                                                                                ? 'bg-blue-600 text-white border-blue-600'
                                                                                : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-blue-300'
                                                                        }`}
                                                                    >
                                                                        {cat.name}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Publish mode toggle */}
                                                    {wpConnected && (
                                                        <div className="flex gap-2">
                                                            {(['draft', 'publish'] as const).map(s => (
                                                                <button
                                                                    key={s}
                                                                    onClick={() => setWpPublishStatus(s)}
                                                                    className={`flex-1 py-2 text-[10px] font-bold rounded-lg border transition-all ${
                                                                        wpPublishStatus === s
                                                                            ? s === 'publish' ? 'bg-green-600 text-white border-green-600' : 'bg-amber-500 text-white border-amber-500'
                                                                            : 'bg-gray-50 text-gray-400 border-gray-200'
                                                                    }`}
                                                                >
                                                                    {s === 'publish' ? '🟢 PUBLICAR AHORA' : '🟡 GUARDAR BORRADOR'}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* Publish button */}
                                                    {wpConnected && (
                                                        <button
                                                            onClick={handlePublishWordPress}
                                                            disabled={wpPublishing || !editableHeadline}
                                                            className={`w-full py-3.5 rounded-xl font-black flex items-center justify-center gap-2 text-sm transition-all ${
                                                                wpPublishing
                                                                    ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                                                    : 'bg-blue-700 hover:bg-blue-600 text-white shadow-lg hover:shadow-blue-700/30 hover:scale-[1.02] active:scale-[0.98]'
                                                            }`}
                                                        >
                                                            {wpPublishing
                                                                ? <><Loader2 className="w-4 h-4 animate-spin" /> Publicando en WP...</>
                                                                : <><Newspaper className="w-4 h-4" /> PUBLICAR EN WORDPRESS</>
                                                            }
                                                        </button>
                                                    )}

                                                    {/* Result */}
                                                    {wpPublishedPost && (
                                                        <div className="bg-green-50 border border-green-300 rounded-xl p-4 space-y-2">
                                                            <p className="text-xs font-bold text-green-700 flex items-center gap-2">
                                                                <Check className="w-4 h-4" /> ¡Publicado exitosamente!
                                                            </p>
                                                            <a href={wpPublishedPost.postUrl} target="_blank" rel="noreferrer"
                                                                className="flex items-center gap-1.5 text-[11px] text-blue-600 hover:underline font-medium">
                                                                <Link className="w-3 h-3" /> Ver post público
                                                            </a>
                                                            <a href={wpPublishedPost.editUrl} target="_blank" rel="noreferrer"
                                                                className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:underline">
                                                                <Edit3 className="w-3 h-3" /> Editar en WP Admin
                                                            </a>
                                                        </div>
                                                    )}

                                                    {wpError && !wpShowConfig && (
                                                        <p className="text-[10px] text-red-500 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{wpError}</p>
                                                    )}

                                                    {!wpConnected && (
                                                        <button
                                                            onClick={() => setWpShowConfig(true)}
                                                            className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm bg-blue-700 text-white hover:bg-blue-600 transition-all"
                                                        >
                                                            <Newspaper className="w-4 h-4" /> CONFIGURAR WORDPRESS
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Re-paste button siempre visible */}
                                        {(activePreviewTab === Platform.X || activePreviewTab === Platform.FACEBOOK) && (
                                            <button
                                                onClick={() => handleRemotePaste(activePreviewTab === Platform.X ? 'x' : 'facebook')}
                                                className="w-full py-2 bg-gray-50 border border-gray-200 hover:border-slate-500 text-gray-500 hover:text-gray-800 text-xs font-bold rounded-lg flex items-center justify-center gap-2 transition-all"
                                            >
                                                🔄 Pegar imagen de nuevo (RPA)
                                            </button>
                                        )}

                                        <button
                                            onClick={handlePublishAll}
                                            className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-slate-900 font-bold rounded-xl shadow-sm flex items-center justify-center gap-2"
                                        >
                                            <Rocket className="w-5 h-5" />
                                            PUBLICAR EN TODAS LAS REDES
                                        </button>
                                    </div>


                                </div>
                            </div>
                        )}

                        {/* NAV BUTTONS */}
                        {draft && (
                            <div className="mt-8 flex justify-between border-t border-gray-200 pt-6">
                                <button onClick={prevStep} disabled={currentStep === 1} className="px-6 py-3 rounded-lg font-bold text-gray-500 hover:text-gray-800 hover:bg-gray-100 disabled:opacity-0 transition-all flex items-center gap-2">
                                    <ArrowLeft className="w-4 h-4" /> VOLVER
                                </button>
                                <button onClick={nextStep} disabled={currentStep === 3} className="px-8 py-3 bg-white text-black hover:bg-gray-100 disabled:opacity-0 rounded-lg font-bold transition-all flex items-center gap-2 shadow-lg shadow-white/10">
                                    CONTINUAR <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}

                    </div>
                )}
            </div>
            {/* VIDEO EDITOR OVERLAY */}
            {showVideoEditor && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/95 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                    <div className="bg-white border border-gray-200 w-full max-w-6xl h-[85vh] rounded-xl shadow-md flex flex-col overflow-hidden ring-1 ring-gray-200">

                        {/* Header */}
                        <div className="flex justify-between items-center p-4 border-b border-gray-200 bg-gray-50">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-pink-600 rounded-xl flex items-center justify-center shadow-lg shadow-pink-900/20">
                                    <Film className="w-5 h-5 text-slate-900" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-800 text-lg">Studio de Video IA</h3>
                                    <p className="text-xs text-gray-500">Renderizado Neural (Puerto 8000)</p>
                                </div>
                            </div>
                            <button onClick={() => setShowVideoEditor(false)} className="p-2 hover:bg-gray-100 text-gray-500 hover:text-gray-800 rounded-full transition-colors">
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="flex-1 flex overflow-hidden">
                            {/* Sidebar Controls */}
                            <div className="w-80 border-r border-gray-200 bg-gray-50/30 p-5 space-y-6 overflow-y-auto">

                                <div>
                                    <label className="text-xs font-bold text-slate-800 mb-2 block">ESTILO VISUAL</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {['Documental', 'Cinemático', 'Noticias', 'TikTok'].map(s => (
                                            <button
                                                key={s}
                                                onClick={() => setVideoSettings(p => ({ ...p, style: s.toLowerCase() }))}
                                                className={`px-3 py-2 text-xs rounded-lg border transition-all ${videoSettings.style === s.toLowerCase() ? 'bg-pink-600 text-slate-800 border-pink-500' : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'}`}
                                            >
                                                {s}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs font-bold text-slate-800 mb-2 block">DURACIÓN IMAGEN</label>
                                    <input
                                        type="range" min="2" max="10"
                                        value={videoSettings.durationPerImage}
                                        onChange={e => setVideoSettings(p => ({ ...p, durationPerImage: parseInt(e.target.value) }))}
                                        className="w-full accent-pink-500"
                                    />
                                    <div className="flex justify-between text-[10px] text-gray-400 mt-1">
                                        <span>2s (Rápido)</span>
                                        <span className="text-pink-400 font-bold">{videoSettings.durationPerImage}s</span>
                                        <span>10s (Lento)</span>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl p-3 border border-gray-200">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={videoSettings.useMusic}
                                            onChange={e => setVideoSettings(p => ({ ...p, useMusic: e.target.checked }))}
                                            className="rounded bg-slate-700 border-gray-300 accent-pink-500"
                                        />
                                        <span className="text-xs text-slate-800 font-medium">Música de fondo épica</span>
                                    </label>
                                </div>

                                <div className="pt-4 border-t border-gray-200">
                                    <p className="text-[10px] text-gray-400 mb-2 text-center">
                                        Se usarán {selectedImages.length} imágenes y el guion TTS.
                                    </p>
                                    <button
                                        onClick={handleVideoGeneration}
                                        className="w-full py-4 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-slate-900 font-bold rounded-xl shadow-lg shadow-pink-900/30 flex items-center justify-center gap-2 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                                    >
                                        <Play className="w-5 h-5 fill-current" />
                                        RENDERIZAR AHORA
                                    </button>
                                </div>
                            </div>

                            {/* Preview Area */}
                            <div className="flex-1 bg-gray-100 relative flex flex-col items-center justify-center p-8 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-white">
                                {videoUrl ? (
                                    <div className="w-full max-w-3xl aspect-video rounded-xl overflow-hidden shadow-md ring-1 ring-slate-800 relative group">
                                        <video src={videoUrl} controls autoPlay className="w-full h-full object-cover" />
                                    </div>
                                ) : (
                                    <div className="text-center space-y-4 opacity-50">
                                        <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto border-2 border-gray-200 border-dashed">
                                            <Film className="w-10 h-10 text-gray-500" />
                                        </div>
                                        <p className="text-gray-400 font-mono text-sm">ESPERANDO RENDERIZADO...</p>
                                    </div>
                                )}

                                {/* Script Preview */}
                                <div className="absolute bottom-8 left-8 right-8 bg-gray-50 backdrop-blur border border-white/10 p-4 rounded-xl">
                                    <p className="text-xs text-gray-500 font-mono line-clamp-2">
                                        <span className="text-pink-500 mr-2">TTS SCRIPT:</span>
                                        {editableVideoScript || "Sin guion definido..."}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* OMNI POSTING OVERLAY (Simple) */}
            {showRemoteBrowser && (
                <div className="fixed inset-0 z-[100] bg-gray-50 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
                    <div className="bg-gray-50 border border-gray-200 p-8 rounded-[30px] shadow-md flex flex-col items-center gap-6 max-w-sm text-center">
                        <div className="w-20 h-20 bg-gray-800/10 rounded-full flex items-center justify-center text-green-600 animate-pulse ring-1 ring-emerald-500/20">
                            <Rocket className="w-10 h-10" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 uppercase tracking-tighter">Preparando Post...</h3>
                            <p className="text-gray-500 text-xs mt-2 leading-relaxed">
                                Se abrirá una ventana de Chrome para el post. <br/>
                                <span className="text-green-600 font-bold">¡Suelta el mouse!</span> El sistema pegará la imagen automáticamente.
                            </p>
                        </div>
                        
                        <div className="flex flex-col gap-2 w-full">
                            <button 
                                onClick={handleRemotePaste}
                                className="w-full py-3 bg-violet-600 hover:bg-violet-500 text-slate-900 font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
                            >
                                <Copy className="w-4 h-4" /> RE-INTENTAR PEGADO (RPA)
                            </button>
                            <button 
                                onClick={() => setShowRemoteBrowser(false)}
                                className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-500 font-bold rounded-xl transition-all"
                            >
                                CERRAR ESTADO
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};










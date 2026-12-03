
import React, { useState } from 'react';
import { useNexus } from '../core/NexusContext';
import {
    openExternalGenerator,
    formatMidjourneyPrompt,
    getAvailableGenerators,
    getGeneratorInstructions,
    ImageGeneratorId
} from '../services/imageGen';
import { copyToClipboard } from '../services/share';
import {
    Image, Video, Wand2, Copy, Check, ExternalLink,
    Sparkles, Download, Palette, Film, Type, Music,
    Layers, Zap, RefreshCw, ChevronRight, Play, Scissors,
    Clock, Settings2
} from 'lucide-react';

// Generadores de imagen disponibles
const IMAGE_GENERATORS = getAvailableGenerators();

// Plantillas de video para diferentes plataformas
const VIDEO_TEMPLATES = [
    { id: 'tiktok', name: 'TikTok/Reels', duration: '15-60s', aspect: '9:16', icon: Video },
    { id: 'youtube_short', name: 'YouTube Short', duration: '60s', aspect: '9:16', icon: Play },
    { id: 'youtube_long', name: 'YouTube', duration: '5-10min', aspect: '16:9', icon: Film },
    { id: 'story', name: 'Historia/Story', duration: '15s', aspect: '9:16', icon: Clock },
];

// Editores de video externos
const VIDEO_EDITORS = [
    { id: 'capcut', name: 'CapCut', url: 'https://www.capcut.com/editor', free: true },
    { id: 'canva', name: 'Canva Video', url: 'https://www.canva.com/create/videos/', free: true },
    { id: 'veed', name: 'Veed.io', url: 'https://www.veed.io/new', free: true },
    { id: 'runway', name: 'Runway ML', url: 'https://app.runwayml.com/', free: false, ai: true },
    { id: 'invideo', name: 'InVideo AI', url: 'https://invideo.io/make/ai-video-generator/', free: true, ai: true },
];

export const MediaStudio: React.FC = () => {
    const { addLog } = useNexus();

    // Image Generation State
    const [imagePrompt, setImagePrompt] = useState('');
    const [selectedGenerator, setSelectedGenerator] = useState<ImageGeneratorId>('stable_diffusion');
    const [imageSettings, setImageSettings] = useState({
        aspectRatio: '16:9' as '1:1' | '16:9' | '9:16' | '4:3',
        style: 'scenic' as 'raw' | 'scenic' | 'expressive',
        version: '6.1' as '5.2' | '6.0' | '6.1'
    });
    const [copied, setCopied] = useState<string | null>(null);
    const [generating, setGenerating] = useState(false);

    // Video State
    const [videoScript, setVideoScript] = useState('');
    const [selectedTemplate, setSelectedTemplate] = useState('tiktok');

    // Handlers
    const handleGenerateImage = async () => {
        if (!imagePrompt.trim()) return;

        setGenerating(true);
        addLog('INFO', `Abriendo ${selectedGenerator} para generar imagen...`, 'MEDIA');

        // Formatear prompt según el generador
        let formattedPrompt = imagePrompt;
        if (selectedGenerator === 'midjourney') {
            formattedPrompt = formatMidjourneyPrompt(imagePrompt, imageSettings);
        }

        const result = await openExternalGenerator(selectedGenerator as ImageGeneratorId, formattedPrompt);

        if (result.success) {
            addLog('SUCCESS', `${selectedGenerator} abierto. ${result.copiedToClipboard ? 'Prompt copiado.' : ''}`, 'MEDIA');
        } else {
            addLog('WARN', result.error || 'Error abriendo generador', 'MEDIA');
        }

        setGenerating(false);
    };

    const handleCopyPrompt = async () => {
        let formattedPrompt = imagePrompt;
        if (selectedGenerator === 'midjourney') {
            formattedPrompt = formatMidjourneyPrompt(imagePrompt, imageSettings);
        }
        await copyToClipboard(formattedPrompt);
        setCopied('prompt');
        setTimeout(() => setCopied(null), 2000);
        addLog('INFO', 'Prompt copiado al portapapeles', 'MEDIA');
    };

    const handleOpenVideoEditor = (editorUrl: string, editorName: string) => {
        // Copiar script al portapapeles primero
        if (videoScript) {
            copyToClipboard(videoScript);
        }
        window.open(editorUrl, '_blank');
        addLog('INFO', `Abriendo ${editorName}. Script copiado al portapapeles.`, 'MEDIA');
    };

    return (
        <div className="h-full bg-white text-gray-800 flex flex-col overflow-hidden">

            {/* Header */}
            <div className="h-14 bg-white border-b border-gray-200 flex items-center px-6 shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-pink-500 rounded flex items-center justify-center">
                        <Wand2 className="w-4 h-4 text-slate-900" />
                    </div>
                    <div>
                        <h1 className="text-sm font-black text-slate-900 tracking-wider">ESTUDIO MULTIMEDIA</h1>
                        <p className="text-[9px] text-gray-400 font-mono">GENERACIÓN DE IMÁGENES Y VIDEO CON IA</p>
                    </div>
                </div>
            </div>

            {/* Main Content - Two columns */}
            <div className="flex-1 flex overflow-hidden">

                {/* LEFT: Image Generation */}
                <div className="flex-1 border-r border-gray-200 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-200 bg-gray-50">
                        <h2 className="text-xs font-bold text-purple-400 uppercase tracking-widest flex items-center gap-2">
                            <Image className="w-4 h-4" /> Generador de Imágenes IA
                        </h2>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {/* Prompt Input */}
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-2 block">Descripción de la imagen</label>
                            <textarea
                                value={imagePrompt}
                                onChange={e => setImagePrompt(e.target.value)}
                                placeholder="Describe la imagen que quieres generar. Ej: 'Un político corrupto huyendo con maletas de dinero, estilo realista, iluminación dramática, fotografía periodística'"
                                className="w-full h-32 bg-white border border-gray-200 rounded-lg p-4 text-sm text-slate-900 placeholder:text-gray-500 focus:border-purple-500 outline-none resize-none"
                            />
                        </div>

                        {/* Generator Selection */}
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-3 block">Selecciona Generador</label>
                            <div className="grid grid-cols-2 gap-2">
                                {IMAGE_GENERATORS.map(gen => (
                                    <button
                                        key={gen.id}
                                        onClick={() => setSelectedGenerator(gen.id)}
                                        className={`p-3 rounded-lg border text-left transition-all ${selectedGenerator === gen.id
                                                ? 'bg-purple-900/30 border-purple-500 text-purple-300'
                                                : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                                            }`}
                                    >
                                        <div className="text-xs font-bold mb-1">{gen.name}</div>
                                        <div className="text-[9px] text-gray-400 line-clamp-1">{gen.instructions}</div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Midjourney Settings (only show if selected) */}
                        {selectedGenerator === 'midjourney' && (
                            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 space-y-4">
                                <div className="text-xs font-bold text-gray-500 flex items-center gap-2">
                                    <Settings2 className="w-3 h-3" /> Ajustes Midjourney
                                </div>

                                <div className="grid grid-cols-3 gap-3">
                                    <div>
                                        <label className="text-[10px] text-gray-400 mb-1 block">Aspecto</label>
                                        <select
                                            value={imageSettings.aspectRatio}
                                            onChange={e => setImageSettings(s => ({ ...s, aspectRatio: e.target.value as any }))}
                                            className="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs text-slate-900"
                                        >
                                            <option value="16:9">16:9 Landscape</option>
                                            <option value="9:16">9:16 Portrait</option>
                                            <option value="1:1">1:1 Square</option>
                                            <option value="4:3">4:3 Classic</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[10px] text-gray-400 mb-1 block">Versión</label>
                                        <select
                                            value={imageSettings.version}
                                            onChange={e => setImageSettings(s => ({ ...s, version: e.target.value as any }))}
                                            className="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs text-slate-900"
                                        >
                                            <option value="6.1">v6.1 (Newest)</option>
                                            <option value="6.0">v6.0</option>
                                            <option value="5.2">v5.2</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-[10px] text-gray-400 mb-1 block">Estilo</label>
                                        <select
                                            value={imageSettings.style}
                                            onChange={e => setImageSettings(s => ({ ...s, style: e.target.value as any }))}
                                            className="w-full bg-white border border-gray-200 rounded px-2 py-1.5 text-xs text-slate-900"
                                        >
                                            <option value="scenic">Scenic</option>
                                            <option value="raw">Raw</option>
                                            <option value="expressive">Expressive</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Actions */}
                        <div className="flex gap-3">
                            <button
                                onClick={handleGenerateImage}
                                disabled={!imagePrompt.trim() || generating}
                                className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:from-slate-800 disabled:to-slate-800 text-slate-900 font-bold py-3 px-6 rounded-lg flex items-center justify-center gap-2 transition-all"
                            >
                                {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                {generating ? 'ABRIENDO...' : 'GENERAR IMAGEN'}
                            </button>
                            <button
                                onClick={handleCopyPrompt}
                                disabled={!imagePrompt.trim()}
                                className="px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center gap-2"
                            >
                                {copied === 'prompt' ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                            </button>
                        </div>

                        {/* Instructions */}
                        {selectedGenerator && (
                            <div className="bg-blue-950/30 border border-blue-500/30 rounded-lg p-4 text-xs text-blue-200/80">
                                <div className="flex items-center gap-2 text-blue-400 font-bold mb-2">
                                    <Zap className="w-3 h-3" /> Instrucciones
                                </div>
                                {getGeneratorInstructions(selectedGenerator)}
                            </div>
                        )}
                    </div>
                </div>

                {/* RIGHT: Video Editor */}
                <div className="flex-1 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-200 bg-gray-50">
                        <h2 className="text-xs font-bold text-pink-400 uppercase tracking-widest flex items-center gap-2">
                            <Video className="w-4 h-4" /> Editor de Video / Scripts
                        </h2>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {/* Video Templates */}
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-3 block">Formato de Video</label>
                            <div className="grid grid-cols-2 gap-2">
                                {VIDEO_TEMPLATES.map(template => (
                                    <button
                                        key={template.id}
                                        onClick={() => setSelectedTemplate(template.id)}
                                        className={`p-3 rounded-lg border text-left transition-all ${selectedTemplate === template.id
                                                ? 'bg-pink-900/30 border-pink-500 text-pink-300'
                                                : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                                            }`}
                                    >
                                        <div className="flex items-center gap-2 mb-1">
                                            <template.icon className="w-4 h-4" />
                                            <span className="text-xs font-bold">{template.name}</span>
                                        </div>
                                        <div className="text-[9px] text-gray-400">{template.duration} • {template.aspect}</div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Script Input */}
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-2 block">Guión / Script</label>
                            <textarea
                                value={videoScript}
                                onChange={e => setVideoScript(e.target.value)}
                                placeholder="Escribe o pega el guión generado por NEXUS aquí. Se copiará automáticamente cuando abras un editor."
                                className="w-full h-40 bg-white border border-gray-200 rounded-lg p-4 text-sm text-slate-900 placeholder:text-gray-500 focus:border-pink-500 outline-none resize-none font-mono"
                            />
                        </div>

                        {/* Video Editors */}
                        <div>
                            <label className="text-xs font-bold text-gray-500 mb-3 block">Editores de Video (Externos)</label>
                            <div className="space-y-2">
                                {VIDEO_EDITORS.map(editor => (
                                    <button
                                        key={editor.id}
                                        onClick={() => handleOpenVideoEditor(editor.url, editor.name)}
                                        className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg flex items-center justify-between hover:border-pink-500/50 hover:bg-gray-100 transition-all group"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Film className="w-5 h-5 text-gray-500 group-hover:text-pink-400" />
                                            <div className="text-left">
                                                <div className="text-sm font-bold text-slate-900">{editor.name}</div>
                                                <div className="text-[9px] text-gray-400 flex items-center gap-2">
                                                    {editor.free ? <span className="text-green-600">GRATIS</span> : <span className="text-yellow-400">PRO</span>}
                                                    {editor.ai && <span className="bg-purple-500/20 text-purple-300 px-1.5 rounded">IA</span>}
                                                </div>
                                            </div>
                                        </div>
                                        <ExternalLink className="w-4 h-4 text-gray-400 group-hover:text-pink-400" />
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Tips */}
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                            <div className="text-[10px] font-bold text-gray-400 uppercase mb-2">Flujo de Trabajo Sugerido</div>
                            <ol className="text-xs text-gray-500 space-y-1.5 list-decimal list-inside">
                                <li>Genera el guión en la pestaña <strong className="text-slate-900">Redacción</strong></li>
                                <li>Copia el guión aquí o el Video Script del contenido generado</li>
                                <li>Genera imágenes con los prompts visuales</li>
                                <li>Abre un editor de video y pega el guión</li>
                                <li>Usa las imágenes generadas como B-roll</li>
                            </ol>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MediaStudio;



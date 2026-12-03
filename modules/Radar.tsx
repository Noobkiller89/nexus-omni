
import React, { useState, useEffect, useMemo } from 'react';
import { useNexus } from '../core/NexusContext';
import { captureSignals } from '../services/ingestion';
import { Platform, IntelItem } from '../types';
import { PLATFORM_META } from '../lib/constants';
import { 
    Radar as RadarIcon, Search, Check, Plus, ExternalLink, Filter, 
    Skull, Zap, Eye, Globe, Cpu, Activity, TrendingUp
} from 'lucide-react';

type ScanStatus = 'IDLE' | 'SCANNING' | 'SUCCESS' | 'ERROR';

// --- COMPONENTES VISUALES AVANZADOS (Micro-UI) ---

const SmoothSparkline = ({ data, color, id }: { data: number[], color: string, id: string }) => {
    if (data.length < 2) return <div className="h-full w-full bg-gray-100/20 animate-pulse rounded"></div>;
    
    // Configuración de dimensiones relativas
    const width = 100;
    const height = 100;
    const padding = 10; // Margen interno para evitar cortes en el stroke
    const graphHeight = height - (padding * 2);

    const max = Math.max(...data, 100); 
    const min = Math.min(...data, 0);
    const range = max - min || 1;
    
    // Generar puntos normalizados con padding
    const points = data.map((val, i) => {
        const x = (i / (data.length - 1)) * width;
        const normalizedVal = (val - min) / range;
        // Invertimos Y porque SVG 0 está arriba. 
        // padding + (1 - val) * height disponible
        const y = padding + (1 - normalizedVal) * graphHeight;
        return `${x},${y}`;
    });

    const linePath = `M ${points.join(' L ')}`;
    const areaPath = `${linePath} L ${width},${height} L 0,${height} Z`;

    return (
        <div className="w-full h-full relative overflow-hidden rounded-sm">
            <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={`w-full h-full ${color}`}>
                <defs>
                    <linearGradient id={`grad-${id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                    </linearGradient>
                </defs>
                {/* Area con gradiente */}
                <path d={areaPath} fill={`url(#grad-${id})`} stroke="none" />
                {/* Línea principal */}
                <path 
                    d={linePath} 
                    fill="none" 
                    stroke="currentColor" 
                    strokeWidth="2" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                />
                {/* Punto final indicador */}
                <circle cx="100%" cy={points[points.length-1].split(',')[1]} r="3" fill="currentColor" className="animate-pulse" />
            </svg>
        </div>
    );
};

const ThreatBadge = ({ level }: { level: number }) => {
    const color = level > 75 ? 'bg-red-500 text-slate-900 shadow-[0_0_10px_rgba(239,68,68,0.4)]' : 
                 level > 50 ? 'bg-orange-500 text-black shadow-[0_0_10px_rgba(249,115,22,0.4)]' : 
                 'bg-gray-800 text-black shadow-[0_0_10px_rgba(16,185,129,0.4)]';
    return (
        <div className={`px-1.5 py-0.5 text-[9px] font-black tracking-tighter rounded ${color}`}>
            LVL.{level}
        </div>
    );
};

// --- LOGICA PRINCIPAL ---

export const Radar: React.FC = () => {
    const { addLog, addToQueue, queue } = useNexus();
    
    // Core State
    const [query, setQuery] = useState('ecuador');
    const [feed, setFeed] = useState<IntelItem[]>([]);
    const [hoveredItem, setHoveredItem] = useState<IntelItem | null>(null);
    
    // Filter State
    const [activePlatforms, setActivePlatforms] = useState<Platform[]>(Object.values(Platform));
    const [minIndignation, setMinIndignation] = useState(0);
    const [sentimentFilter, setSentimentFilter] = useState<'ALL' | 'NEG' | 'POS'>('ALL');

    // System State
    const [statusMap, setStatusMap] = useState<Record<Platform, ScanStatus>>({
        [Platform.WEB]: 'IDLE', [Platform.X]: 'IDLE', [Platform.FACEBOOK]: 'IDLE',
        [Platform.INSTAGRAM]: 'IDLE', [Platform.TIKTOK]: 'IDLE', [Platform.YOUTUBE]: 'IDLE'
    });

    // --- ACCIONES ---

    const togglePlatform = (p: Platform) => {
        setActivePlatforms(prev => prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]);
    };

    const runParallelScan = async () => {
        if (!query.trim()) return;
        setFeed([]); 
        const allPlatforms = Object.values(Platform);
        
        // Reset Status
        const initialStatus = { ...statusMap };
        allPlatforms.forEach(p => initialStatus[p] = 'SCANNING');
        setStatusMap(initialStatus);
        
        addLog('INFO', `EJECUTANDO PROTOCOLO INTERCEPCIÓN: "${query.toUpperCase()}"`, 'RADAR_CORE');

        const promises = allPlatforms.map(async (platform) => {
            const meta = PLATFORM_META[platform];
            try {
                // Tactical Jitter
                await new Promise(r => setTimeout(r, 500 + Math.random() * 1500)); 
                
                const result = await captureSignals(query, platform, meta.query);
                
                if (result.error || result.items.length === 0) {
                    setStatusMap(prev => ({ ...prev, [platform]: 'ERROR' }));
                    addLog('WARN', `SEÑAL PERDIDA: ${platform}`, 'NET_OPS');
                } else {
                    setStatusMap(prev => ({ ...prev, [platform]: 'SUCCESS' }));
                    setFeed(prev => {
                        const existingIds = new Set(prev.map(i => i.headline));
                        const uniqueNew = result.items.filter(i => !existingIds.has(i.headline));
                        return [...prev, ...uniqueNew].sort((a, b) => b.rawDate - a.rawDate);
                    });
                }
            } catch (error) {
                setStatusMap(prev => ({ ...prev, [platform]: 'ERROR' }));
            }
        });

        await Promise.all(promises);
        addLog('SUCCESS', 'BARRIDO ESPECTRAL COMPLETADO. ESPERANDO COMANDOS.', 'RADAR_CORE');
    };

    const handleAddToQueue = (item: IntelItem) => {
        addToQueue([item]);
        addLog('INFO', `OBJETIVO ID [${item.id.split('-')[1]}] CAPTURADO`, 'STAGING');
    };

    const isQueued = (headline: string) => queue.some(q => q.headline === headline);

    useEffect(() => { runParallelScan(); }, []);

    // --- COMPUTED DATA ---

    const visibleFeed = useMemo(() => {
        return feed.filter(item => {
            if (!activePlatforms.includes(item.source)) return false;
            if (item.indignationScore < minIndignation) return false;
            if (sentimentFilter !== 'ALL' && item.sentiment !== sentimentFilter) return false;
            return true;
        });
    }, [feed, activePlatforms, minIndignation, sentimentFilter]);

    const stats = useMemo(() => {
        if (feed.length === 0) return null;
        const indignationTrend = visibleFeed.slice(0, 20).map(i => i.indignationScore).reverse();
        const threatTrend = visibleFeed.slice(0, 20).map(i => i.cognitiveThreat).reverse();
        const avgThreat = Math.round(visibleFeed.reduce((acc, c) => acc + c.cognitiveThreat, 0) / (visibleFeed.length || 1));
        
        return { indignationTrend, threatTrend, avgThreat, count: visibleFeed.length };
    }, [visibleFeed, feed]);

    // --- RENDER ---

    return (
        <div className="h-full bg-white text-gray-800 flex flex-col overflow-hidden font-sans selection:bg-gray-800/30">
            
            {/* --- 1. HUD SUPERIOR (METRICS) --- */}
            <div className="h-20 bg-white border-b border-gray-200 flex items-center px-4 gap-6 shrink-0 z-30 shadow-md relative">
                
                {/* Brand / Status */}
                <div className="w-48 shrink-0">
                    <div className="flex items-center gap-2 text-green-600 mb-1">
                        <Activity className="w-4 h-4 animate-pulse" />
                        <span className="text-[10px] font-black tracking-[0.2em]">SYSTEM_ONLINE</span>
                    </div>
                    <div className="h-1 w-full bg-gray-50 rounded-full overflow-hidden">
                        <div className="h-full bg-gray-800 w-[85%] animate-[pulse_3s_infinite]"></div>
                    </div>
                    <div className="flex justify-between text-[9px] text-gray-500 mt-1 font-mono">
                        <span>CPU: 12%</span>
                        <span>NET: 450Mbps</span>
                    </div>
                </div>

                {/* Vertical Divider */}
                <div className="w-px h-10 bg-gray-100"></div>

                {/* Sparkline 1: Indignation */}
                <div className="flex-1 max-w-xs h-full py-3 flex flex-col justify-center overflow-hidden">
                    <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-1">
                        <span>Indignación Global</span>
                        <span className="text-red-500">{stats ? stats.indignationTrend[stats.indignationTrend.length-1] : 0}%</span>
                    </div>
                    <div className="flex-1 h-full w-full">
                        <SmoothSparkline data={stats?.indignationTrend || [0,0]} color="text-red-500" id="ind" />
                    </div>
                </div>

                {/* Sparkline 2: Cognitive Threat */}
                <div className="flex-1 max-w-xs h-full py-3 flex flex-col justify-center overflow-hidden">
                    <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase mb-1">
                        <span>Amenaza Cognitiva</span>
                        <span className="text-orange-500">{stats ? stats.avgThreat : 0} IDX</span>
                    </div>
                    <div className="flex-1 h-full w-full">
                        <SmoothSparkline data={stats?.threatTrend || [0,0]} color="text-orange-500" id="threat" />
                    </div>
                </div>

                {/* Search Module (Integrated in HUD) */}
                <div className="flex-1 flex justify-end">
                    <div className="relative group w-full max-w-md">
                        <div className="absolute -inset-0.5 bg-gradient-to-r from-emerald-500 to-blue-500 rounded opacity-20 group-focus-within:opacity-100 transition duration-500 blur"></div>
                        <div className="relative flex bg-white rounded border border-gray-200 items-center overflow-hidden">
                            <div className="pl-3 pr-2 text-gray-400">
                                <Search className="w-4 h-4" />
                            </div>
                            <input 
                                value={query}
                                onChange={e => setQuery(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && runParallelScan()}
                                placeholder="VECTOR DE BÚSQUEDA (ENTER PARA EJECUTAR)"
                                className="w-full bg-transparent border-none text-slate-900 text-xs font-mono py-2.5 focus:ring-0 placeholder:text-gray-500"
                            />
                            <button 
                                onClick={runParallelScan}
                                className="px-4 py-2 bg-gray-50 border-l border-gray-200 text-[10px] font-bold text-green-600 hover:bg-gray-100 hover:text-green-600 transition-colors uppercase tracking-wider"
                            >
                                SCAN
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- MAIN WORKSPACE (SPLIT VIEW) --- */}
            <div className="flex-1 flex overflow-hidden z-0">
                
                {/* --- 2. LEFT PANEL: TACTICAL FILTERS --- */}
                <div className="w-64 bg-white border-r border-gray-200 p-4 flex flex-col gap-6 shrink-0 z-20 shadow-[5px_0_20px_rgba(0,0,0,0.5)]">
                    
                    {/* Filter: Source */}
                    <div>
                        <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                            <Globe className="w-3 h-3" /> Canales de Origen
                        </h3>
                        <div className="space-y-1">
                            {Object.keys(Platform).map(key => {
                                const p = key as Platform;
                                const status = statusMap[p];
                                const active = activePlatforms.includes(p);
                                return (
                                    <button
                                        key={p}
                                        onClick={() => togglePlatform(p)}
                                        className={`w-full flex items-center justify-between px-3 py-2 rounded border text-[10px] font-bold transition-all ${
                                            active 
                                            ? 'bg-gray-50 border-emerald-900/50 text-green-600' 
                                            : 'bg-transparent border-transparent text-gray-500 hover:bg-gray-50'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <div className={`w-1.5 h-1.5 rounded-full ${status === 'SCANNING' ? 'bg-yellow-400 animate-pulse' : status === 'SUCCESS' ? 'bg-gray-800' : status === 'ERROR' ? 'bg-red-500' : 'bg-slate-700'}`}></div>
                                            {p}
                                        </div>
                                        {active && <Check className="w-3 h-3" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Filter: Thresholds */}
                    <div>
                        <h3 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                            <Filter className="w-3 h-3" /> Filtros de Señal
                        </h3>
                        
                        <div className="mb-4">
                            <div className="flex justify-between text-[10px] text-gray-500 mb-1">
                                <span>Min. Indignación</span>
                                <span className="text-slate-900 font-mono">{minIndignation}%</span>
                            </div>
                            <input 
                                type="range" 
                                min="0" max="90" step="10"
                                value={minIndignation}
                                onChange={e => setMinIndignation(Number(e.target.value))}
                                className="w-full h-1 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                            />
                        </div>

                        <div className="grid grid-cols-3 gap-1">
                            {['ALL', 'NEG', 'POS'].map(m => (
                                <button 
                                    key={m}
                                    onClick={() => setSentimentFilter(m as any)}
                                    className={`py-1.5 text-[9px] font-bold border rounded uppercase transition-all ${
                                        sentimentFilter === m 
                                        ? 'bg-gray-100 border-gray-300 text-slate-900' 
                                        : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                                    }`}
                                >
                                    {m}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Stats Box */}
                    <div className="mt-auto bg-gray-50 p-3 rounded border border-gray-200">
                        <div className="text-[9px] text-gray-400 font-bold uppercase mb-2">Estado de Cola</div>
                        <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-gray-700">En Staging</span>
                            <span className="text-green-600 font-mono font-bold">{queue.length}</span>
                        </div>
                        <div className="w-full bg-gray-100 h-1 rounded overflow-hidden">
                            <div className="h-full bg-gray-800 transition-all" style={{width: `${Math.min(queue.length * 5, 100)}%`}}></div>
                        </div>
                    </div>
                </div>

                {/* --- 3. CENTER PANEL: HIGH DENSITY FEED --- */}
                <div className="flex-1 relative bg-white flex flex-col min-w-0">
                    {/* Grid Overlay */}
                    <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none"></div>
                    
                    {/* Feed Header */}
                    <div className="h-10 bg-gray-50 border-b border-gray-200 backdrop-blur flex items-center px-4 justify-between text-[10px] font-mono text-gray-400 uppercase tracking-wider shrink-0">
                        <span>Resultados: {visibleFeed.length} Items</span>
                        <span>Sort: CRONOLÓGICO (DESC)</span>
                    </div>

                    {/* Scrollable Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar relative">
                        {visibleFeed.map((item, idx) => {
                            const inQueue = isQueued(item.headline);
                            const isSelected = hoveredItem?.id === item.id;
                            
                            return (
                                <div 
                                    key={item.id}
                                    onMouseEnter={() => setHoveredItem(item)}
                                    className={`
                                        relative p-3 border-l-2 transition-all duration-200 group cursor-default
                                        ${isSelected 
                                            ? 'bg-gray-100/80 border-l-blue-500 shadow-[0_4px_20px_rgba(0,0,0,0.5)] z-10 scale-[1.01]' 
                                            : 'bg-gray-50/40 border-l-slate-700 hover:bg-gray-100/60 hover:border-l-slate-500'}
                                    `}
                                >
                                    <div className="flex justify-between items-start gap-4">
                                        <div className="flex-1 min-w-0">
                                            {/* Meta Header */}
                                            <div className="flex items-center gap-2 mb-1.5">
                                                <span className={`text-[9px] font-bold px-1.5 rounded border ${PLATFORM_META[item.source].color.replace('text-', 'border-').replace('500', '900')} text-gray-700 bg-white`}>
                                                    {item.source}
                                                </span>
                                                <span className="text-[9px] font-mono text-gray-400">{item.timestamp}</span>
                                                {item.sentiment === 'NEG' && <span className="text-[9px] text-red-500 font-bold flex items-center"><Skull className="w-3 h-3 mr-0.5"/> NEG</span>}
                                            </div>

                                            {/* Content */}
                                            <h4 className={`text-sm font-bold leading-tight mb-1 truncate transition-colors ${isSelected ? 'text-slate-900' : 'text-gray-700'}`}>
                                                {item.headline}
                                            </h4>
                                            <p className="text-[11px] text-gray-400 line-clamp-1 font-mono opacity-80">{item.snippet}</p>
                                        </div>

                                        {/* Metrics & Actions */}
                                        <div className="flex flex-col items-end gap-2 shrink-0">
                                            <div className="flex items-center gap-2">
                                                <ThreatBadge level={item.cognitiveThreat} />
                                                <div className={`text-[9px] font-bold ${item.indignationScore > 70 ? 'text-red-500' : 'text-gray-400'}`}>
                                                    {item.indignationScore}% IND
                                                </div>
                                            </div>
                                            
                                            <div className={`flex gap-1 transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0'}`}>
                                                <button 
                                                    onClick={() => !inQueue && handleAddToQueue(item)}
                                                    disabled={inQueue}
                                                    className="p-1.5 bg-white hover:bg-gray-800 text-slate-900 rounded shadow-lg shadow-emerald-500/20 disabled:bg-slate-700 disabled:text-gray-400"
                                                >
                                                    {inQueue ? <Check className="w-3 h-3"/> : <Plus className="w-3 h-3"/>}
                                                </button>
                                                <a href={item.url} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-slate-600 text-slate-900 rounded">
                                                    <ExternalLink className="w-3 h-3"/>
                                                </a>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {visibleFeed.length === 0 && (
                            <div className="h-full flex flex-col items-center justify-center text-slate-700 opacity-50">
                                <RadarIcon className="w-16 h-16 mb-4 animate-[spin_10s_linear_infinite]" />
                                <div className="text-xs font-mono">SIN TRAFICO EN LA RED</div>
                            </div>
                        )}
                    </div>
                </div>

                {/* --- 4. RIGHT PANEL: DEEP ANALYSIS (Contextual) --- */}
                <div className="w-72 bg-gray-50 border-l border-gray-200 hidden lg:flex flex-col z-20 shadow-[-5px_0_20px_rgba(0,0,0,0.5)]">
                    <div className="p-3 border-b border-gray-200 bg-white/50">
                        <h3 className="text-[10px] font-black text-green-600 uppercase tracking-widest flex items-center gap-2">
                            <Eye className="w-3 h-3" /> Análisis Profundo
                        </h3>
                    </div>

                    <div className="flex-1 p-4 overflow-y-auto">
                        {!hoveredItem ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-500 text-center">
                                <div className="w-12 h-12 border border-gray-200 rounded-full flex items-center justify-center mb-3">
                                    <Cpu className="w-6 h-6 opacity-50" />
                                </div>
                                <p className="text-[10px] font-mono max-w-[150px]">SELECCIONE UN OBJETIVO PARA DESGLOSE TÁCTICO</p>
                            </div>
                        ) : (
                            <div className="space-y-6 animate-in slide-in-from-right-4 fade-in duration-300">
                                {/* Identity Block */}
                                <div>
                                    <div className="text-[9px] text-gray-400 font-bold uppercase mb-1">ID Objetivo</div>
                                    <div className="font-mono text-xs text-slate-900 break-all bg-white p-2 rounded border border-gray-200">
                                        {hoveredItem.id}
                                    </div>
                                </div>

                                {/* Semantic Tags */}
                                <div>
                                    <div className="text-[9px] text-gray-400 font-bold uppercase mb-2">Marcadores Semánticos</div>
                                    <div className="flex flex-wrap gap-1">
                                        {hoveredItem.semanticTags.map(tag => (
                                            <span key={tag} className="px-2 py-1 bg-gray-100 text-blue-300 text-[9px] font-bold rounded border border-gray-200">
                                                #{tag}
                                            </span>
                                        ))}
                                        {hoveredItem.semanticTags.length === 0 && <span className="text-[9px] text-gray-500 italic">Sin tags detectados</span>}
                                    </div>
                                </div>

                                {/* Cognitive Metrics */}
                                <div className="space-y-3">
                                    <div>
                                        <div className="flex justify-between text-[10px] mb-1">
                                            <span className="text-gray-500 font-bold">Potencial Viral</span>
                                            <span className="text-slate-900">{hoveredItem.viralityScore}%</span>
                                        </div>
                                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-blue-500" style={{width: `${hoveredItem.viralityScore}%`}}></div>
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex justify-between text-[10px] mb-1">
                                            <span className="text-gray-500 font-bold">Complejidad (Tokens)</span>
                                            <span className="text-slate-900">{hoveredItem.tokens}</span>
                                        </div>
                                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-purple-500" style={{width: `${Math.min(hoveredItem.tokens, 100)}%`}}></div>
                                        </div>
                                    </div>
                                </div>

                                {/* AI Recommendation */}
                                <div className="bg-emerald-900/10 border border-emerald-900/50 p-3 rounded">
                                    <div className="flex items-center gap-2 text-green-600 mb-2">
                                        <Zap className="w-3 h-3" />
                                        <span className="text-[9px] font-black uppercase">Recomendación IA</span>
                                    </div>
                                    <p className="text-[10px] text-emerald-200/80 leading-relaxed font-mono">
                                        {hoveredItem.sentiment === 'NEG' 
                                            ? 'OPORTUNIDAD DE CONTRA-NARRATIVA. ALTA INDIGNACIÓN DETECTADA. RECOMENDADO: AMPLIFICAR FALLO.' 
                                            : hoveredItem.sentiment === 'POS'
                                            ? 'RIESGO DE IMAGEN. NARRATIVA ADVERSARIA POSITIVA. RECOMENDADO: DESESTABILIZAR / SATIRIZAR.'
                                            : 'SEÑAL NEUTRAL. BAJA PRIORIDAD ESTRATÉGICA.'}
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};



import React, { useState, useEffect, useRef } from 'react';
import { useNexus } from '../core/NexusContext';
import {
    Activity, Layers, Wifi, History, ExternalLink, Calendar,
    MessageSquare, Clock, FileText, Image as ImageIcon, Video,
    Twitter, Facebook, Instagram, Globe, ChevronDown, ChevronUp,
    Trash2, CheckCircle, AlertCircle, RefreshCw, Archive, Package
} from 'lucide-react';
import { Platform } from '../types';
import { getArchives, deleteArchive, ContentArchive } from '../services/api';

const PLATFORM_STYLES: Record<string, string> = {
    X: 'bg-zinc-800 text-slate-900',
    FACEBOOK: 'bg-blue-600 text-slate-900',
    INSTAGRAM: 'bg-gradient-to-r from-purple-500 to-pink-500 text-slate-900',
    TIKTOK: 'bg-white text-slate-900 border border-gray-200',
    YOUTUBE: 'bg-red-600 text-slate-900',
    WEB: 'bg-white text-slate-900',
    MANUAL: 'bg-slate-700 text-gray-700',
};

const ArchiveCard: React.FC<{
    record: ContentArchive;
    onDelete: (id: string) => void;
}> = ({ record, onDelete }) => {
    const [expanded, setExpanded] = useState(false);

    const statusColor = {
        draft: 'text-yellow-400 border-yellow-500/30 bg-yellow-500/5',
        approved: 'text-blue-400 border-blue-500/30 bg-blue-500/5',
        published: 'text-green-600 border-green-400/30 bg-gray-800/5',
    }[record.status] ?? 'text-gray-500 border-gray-200 bg-gray-50';

    return (
        <div className={`border rounded-xl overflow-hidden transition-all group ${statusColor}`}>
            {/* CARD HEADER */}
            <div
                className="p-4 cursor-pointer flex items-start justify-between gap-4 hover:bg-white/5"
                onClick={() => setExpanded(e => !e)}
            >
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded uppercase border ${statusColor}`}>
                            {record.status}
                        </span>
                        <span className="text-[9px] font-mono text-gray-400 flex items-center gap-1">
                            <Calendar className="w-2.5 h-2.5" />
                            {new Date(record.createdAt).toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="text-[9px] text-gray-500 font-mono">{record.id.slice(-10)}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                        {record.content?.headline || record.source?.headline || 'Sin título'}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        {record.publishedPlatforms?.map(p => (
                            <span key={p} className={`text-[9px] font-black px-1.5 py-0.5 rounded ${PLATFORM_STYLES[p] || PLATFORM_STYLES.MANUAL}`}>
                                {p}
                            </span>
                        ))}
                        {record.media?.images?.length > 0 && (
                            <span className="text-[9px] text-purple-400 flex items-center gap-1 bg-purple-500/10 px-1.5 py-0.5 rounded">
                                <ImageIcon className="w-2.5 h-2.5" /> {record.media.images.length} img
                            </span>
                        )}
                        {record.media?.videoUrl && (
                            <span className="text-[9px] text-pink-400 flex items-center gap-1 bg-pink-500/10 px-1.5 py-0.5 rounded">
                                <Video className="w-2.5 h-2.5" /> video
                            </span>
                        )}
                        {record.content?.tweets?.length > 1 && (
                            <span className="text-[9px] text-sky-400 flex items-center gap-1 bg-sky-500/10 px-1.5 py-0.5 rounded">
                                <Twitter className="w-2.5 h-2.5" /> hilo {record.content.tweets.length}
                            </span>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        onClick={e => { e.stopPropagation(); onDelete(record.id); }}
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded hover:bg-red-500/20 text-gray-500 hover:text-red-400 transition-all"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {expanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                </div>
            </div>

            {/* EXPANDED DETAIL */}
            {expanded && (
                <div className="border-t border-white/10 bg-white p-4 space-y-4 text-xs">
                    {/* SOURCE */}
                    {record.source?.url && (
                        <div className="flex items-start gap-3">
                            <Globe className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                            <div>
                                <div className="text-[9px] text-gray-400 uppercase font-bold mb-0.5">Fuente Original</div>
                                <a href={record.source.url} target="_blank" rel="noopener noreferrer"
                                    className="text-green-600 hover:underline line-clamp-1 flex items-center gap-1">
                                    {record.source.headline} <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                </a>
                            </div>
                        </div>
                    )}

                    {/* TWEET THREAD */}
                    {record.content?.tweets?.length > 0 && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-2 flex items-center gap-1">
                                <Twitter className="w-3 h-3" /> Hilo de X ({record.content.tweets.length} tweets)
                            </div>
                            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                                {record.content.tweets.map((t, i) => (
                                    <div key={i} className="bg-gray-50/80 border border-gray-200 rounded p-2 text-gray-700 leading-relaxed">
                                        <span className="text-sky-500 font-bold mr-1">{i + 1}.</span>{t}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* FACEBOOK */}
                    {record.content?.facebook && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-1.5 flex items-center gap-1">
                                <Facebook className="w-3 h-3" /> Facebook
                            </div>
                            <div className="bg-gray-50/80 border border-gray-200 rounded p-2 text-gray-700 leading-relaxed max-h-24 overflow-y-auto">
                                {record.content.facebook}
                            </div>
                        </div>
                    )}

                    {/* INSTAGRAM */}
                    {record.content?.instagram && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-1.5 flex items-center gap-1">
                                <Instagram className="w-3 h-3" /> Instagram
                            </div>
                            <div className="bg-gray-50/80 border border-gray-200 rounded p-2 text-gray-700 leading-relaxed max-h-24 overflow-y-auto">
                                {record.content.instagram}
                            </div>
                        </div>
                    )}

                    {/* VISUAL PROMPT */}
                    {record.content?.visualPrompt && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-1.5 flex items-center gap-1">
                                <ImageIcon className="w-3 h-3" /> Prompt Visual
                            </div>
                            <div className="bg-purple-950/30 border border-purple-800/30 rounded p-2 text-purple-200 font-mono leading-relaxed">
                                {record.content.visualPrompt}
                            </div>
                        </div>
                    )}

                    {/* IMAGES */}
                    {record.media?.images?.length > 0 && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-2 flex items-center gap-1">
                                <ImageIcon className="w-3 h-3" /> Imágenes ({record.media.images.length})
                            </div>
                            <div className="flex gap-2 flex-wrap">
                                {record.media.images.map((url, i) => (
                                    <a key={i} href={url} target="_blank" rel="noopener noreferrer">
                                        <img src={url} alt={`img-${i}`}
                                            className="w-28 h-20 object-cover rounded border border-gray-200 hover:border-green-400 transition-all" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* VIDEO */}
                    {record.media?.videoUrl && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-1.5 flex items-center gap-1">
                                <Video className="w-3 h-3" /> Video
                            </div>
                            <video src={record.media.videoUrl} controls className="w-full max-h-40 rounded border border-gray-200" />
                        </div>
                    )}

                    {/* ARTICLE SNIPPET */}
                    {record.content?.article && (
                        <div>
                            <div className="text-[9px] text-gray-400 uppercase font-bold mb-1.5 flex items-center gap-1">
                                <FileText className="w-3 h-3" /> Artículo HTML
                            </div>
                            <div
                                className="bg-gray-50/80 border border-gray-200 rounded p-2 text-gray-700 leading-relaxed max-h-32 overflow-y-auto prose prose-invert prose-sm"
                                dangerouslySetInnerHTML={{ __html: record.content.article }}
                            />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};


export const Stats: React.FC = () => {
    const { queue, logs, config } = useNexus();
    const [archives, setArchives] = useState<ContentArchive[]>([]);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchArchives();
    }, []);

    const fetchArchives = async () => {
        setLoading(true);
        const result = await getArchives(config.profileId || undefined);
        if (result.success && result.data) {
            setArchives(result.data);
        }
        setLoading(false);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('¿Eliminar este archivo de memoria?')) return;
        const result = await deleteArchive(id);
        if (result.success) {
            setArchives(prev => prev.filter(a => a.id !== id));
        }
    };

    const filtered = archives.filter(a => {
        const matchStatus = filterStatus === 'all' || a.status === filterStatus;
        const term = searchTerm.toLowerCase();
        const matchSearch = !term ||
            (a.content?.headline || '').toLowerCase().includes(term) ||
            (a.source?.headline || '').toLowerCase().includes(term);
        return matchStatus && matchSearch;
    });

    const statsByPlatform = queue.reduce((acc, item) => {
        acc[item.source] = (acc[item.source] || 0) + 1;
        return acc;
    }, {} as Record<string, number>);

    const publishedCount = archives.filter(a => a.status === 'published').length;
    const draftCount = archives.filter(a => a.status === 'draft').length;

    return (
        <div className="p-6 bg-white h-full text-gray-800 overflow-y-auto font-sans relative">
            <div className="absolute inset-0 bg-[linear-gradient(rgba(16,185,129,0.01)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.01)_1px,transparent_1px)] bg-[size:40px_40px]"></div>

            <div className="relative z-10 max-w-7xl mx-auto">
                {/* HEADER */}
                <div className="flex items-center justify-between mb-8">
                    <h2 className="text-xl font-black flex items-center gap-3 text-green-600 tracking-widest">
                        <Archive className="w-6 h-6" /> ARCHIVO DE MEMORIA
                    </h2>
                    <button
                        onClick={fetchArchives}
                        className="flex items-center gap-2 text-xs font-bold text-green-600 hover:text-green-600 bg-gray-800/5 border border-green-400/20 px-3 py-1.5 rounded transition-all"
                    >
                        <RefreshCw className="w-3 h-3" /> REFRESCAR
                    </button>
                </div>

                {/* STATS GRID */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="text-gray-400 text-[10px] font-black uppercase mb-1 tracking-wider flex items-center gap-1"><Package className="w-3 h-3" /> Total Archivado</div>
                        <div className="text-3xl font-black text-slate-900">{archives.length}</div>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="text-gray-400 text-[10px] font-black uppercase mb-1 tracking-wider">Publicados</div>
                        <div className="text-3xl font-black text-green-600">{publishedCount}</div>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="text-gray-400 text-[10px] font-black uppercase mb-1 tracking-wider">Borradores</div>
                        <div className="text-3xl font-black text-yellow-400">{draftCount}</div>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div className="text-gray-400 text-[10px] font-black uppercase mb-1 tracking-wider">Señales Activas</div>
                        <div className="text-3xl font-black text-blue-400">{queue.length}</div>
                    </div>
                </div>

                {/* MAIN CONTENT: archive on right, stats on left */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* LEFT: intel stats */}
                    <div className="space-y-6">
                        <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                            <h3 className="font-black text-gray-500 text-xs uppercase mb-5 flex items-center gap-2">
                                <Layers className="w-4 h-4 text-green-600" /> Distribución Captura
                            </h3>
                            <div className="space-y-3">
                                {Object.keys(Platform).map(p => {
                                    const count = statsByPlatform[p] || 0;
                                    const pct = queue.length > 0 ? (count / queue.length) * 100 : 0;
                                    return (
                                        <div key={p}>
                                            <div className="flex justify-between text-[10px] font-bold mb-1 uppercase">
                                                <span className="text-gray-700">{p}</span>
                                                <span className="text-green-600">{count}</span>
                                            </div>
                                            <div className="h-1.5 bg-white rounded-full overflow-hidden border border-gray-200">
                                                <div className="h-full bg-gray-800 transition-all duration-700" style={{ width: `${pct}%` }}></div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                            <h3 className="font-black text-gray-500 text-xs uppercase mb-4 flex items-center gap-2">
                                <Wifi className="w-4 h-4 text-green-600" /> Actividad Reciente
                            </h3>
                            <div className="space-y-2.5">
                                {logs.slice(0, 8).map(l => (
                                    <div key={l.id} className="text-[10px] font-mono flex items-start gap-2 border-b border-gray-200/80 pb-2">
                                        <Clock className="w-2.5 h-2.5 text-gray-500 shrink-0 mt-0.5" />
                                        <span className={
                                            l.level === 'WARN' ? 'text-yellow-400' :
                                                l.level === 'CRIT' ? 'text-red-400' :
                                                    l.level === 'SUCCESS' ? 'text-green-600' :
                                                        'text-gray-500'
                                        }>{l.text}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* RIGHT: full archive */}
                    <div className="lg:col-span-2">
                        <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden flex flex-col" style={{ minHeight: '600px' }}>
                            <div className="p-4 border-b border-gray-200 space-y-3">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-black text-gray-500 text-xs uppercase flex items-center gap-2">
                                        <History className="w-4 h-4 text-green-600" /> Memoria Completa de Contenido
                                    </h3>
                                    <span className="text-[10px] text-gray-500 font-mono">{filtered.length} registros</span>
                                </div>
                                <div className="flex gap-2 flex-wrap">
                                    {['all', 'draft', 'approved', 'published'].map(s => (
                                        <button
                                            key={s}
                                            onClick={() => setFilterStatus(s)}
                                            className={`text-[10px] font-black px-2.5 py-1 rounded uppercase transition-all ${filterStatus === s
                                                ? 'bg-gray-800 text-black'
                                                : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                                }`}
                                        >
                                            {s === 'all' ? 'Todos' : s}
                                        </button>
                                    ))}
                                    <input
                                        type="text"
                                        value={searchTerm}
                                        onChange={e => setSearchTerm(e.target.value)}
                                        placeholder="Buscar..."
                                        className="flex-1 min-w-28 bg-white border border-gray-200 rounded px-3 py-1 text-[11px] text-slate-900 placeholder:text-gray-500 focus:border-green-400 outline-none"
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                                {loading ? (
                                    <div className="flex items-center justify-center h-64">
                                        <div className="w-8 h-8 border-2 border-green-400 border-t-transparent rounded-full animate-spin" />
                                    </div>
                                ) : filtered.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center h-64 text-gray-500">
                                        <MessageSquare className="w-12 h-12 mb-4 opacity-30" />
                                        <p className="text-sm font-bold italic opacity-50">
                                            {archives.length === 0
                                                ? 'Genera contenido para verlo archivado aquí'
                                                : 'No hay resultados para estos filtros'}
                                        </p>
                                    </div>
                                ) : (
                                    filtered.map(record => (
                                        <ArchiveCard
                                            key={record.id}
                                            record={record}
                                            onDelete={handleDelete}
                                        />
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};



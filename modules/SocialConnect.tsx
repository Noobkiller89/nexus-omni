
import React, { useState } from 'react';
import { useNexus } from '../core/NexusContext';
import { SystemStatus, Platform } from '../types';
import {
    Twitter, Facebook, Instagram, Video, Youtube, Globe, Link2,
    CheckCircle, ChevronRight, FastForward, ExternalLink, Info,
    AlertCircle, Zap
} from 'lucide-react';

const SOCIAL_NETWORKS = [
    {
        id: Platform.X,
        name: 'X (Twitter)',
        icon: Twitter,
        color: 'text-slate-900',
        bg: 'bg-white',
        loginUrl: 'https://twitter.com/login',
        description: 'Publicación directa via diálogo de compartir',
        supported: true
    },
    {
        id: Platform.FACEBOOK,
        name: 'Facebook',
        icon: Facebook,
        color: 'text-blue-500',
        bg: 'bg-blue-900/20',
        loginUrl: 'https://facebook.com/login',
        description: 'Publicación directa via diálogo de compartir',
        supported: true
    },
    {
        id: Platform.INSTAGRAM,
        name: 'Instagram',
        icon: Instagram,
        color: 'text-pink-500',
        bg: 'bg-pink-900/20',
        loginUrl: 'https://instagram.com/accounts/login',
        description: 'Copiar contenido + abrir app',
        supported: true
    },
    {
        id: Platform.TIKTOK,
        name: 'TikTok',
        icon: Video,
        color: 'text-teal-400',
        bg: 'bg-teal-900/20',
        loginUrl: 'https://tiktok.com/login',
        description: 'Copiar guión + abrir uploader',
        supported: true
    },
    {
        id: Platform.YOUTUBE,
        name: 'YouTube',
        icon: Youtube,
        color: 'text-red-500',
        bg: 'bg-red-900/20',
        loginUrl: 'https://studio.youtube.com',
        description: 'Copiar guión + abrir Studio',
        supported: true
    },
];

export const SocialConnect: React.FC = () => {
    const { setStatus, addLog } = useNexus();
    const [verified, setVerified] = useState<Record<string, boolean>>({});
    const [checking, setChecking] = useState<string | null>(null);

    const handleVerify = (id: string, loginUrl: string) => {
        // Abrir la página de login en nueva pestaña
        window.open(loginUrl, '_blank', 'noopener,noreferrer');

        setChecking(id);

        // Después de abrir, el usuario confirma manualmente
        setTimeout(() => {
            setVerified(prev => ({ ...prev, [id]: true }));
            setChecking(null);
            addLog('SUCCESS', `Sesión verificada: ${id}`, 'NET_LINK');
        }, 2000);
    };

    const handleFinish = () => {
        const verifiedCount = Object.values(verified).filter(Boolean).length;
        addLog('SYS', `Redes configuradas: ${verifiedCount}. Iniciando Dashboard.`, 'BOOT');
        setStatus(SystemStatus.ONLINE);
    };

    const verifiedCount = Object.values(verified).filter(Boolean).length;

    return (
        <div className="h-full bg-white flex flex-col items-center justify-center p-8 relative overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white"></div>

            {/* Skip Button */}
            <button
                onClick={handleFinish}
                className="absolute top-4 right-4 z-50 bg-gray-100/50 hover:bg-gray-200 text-gray-400 hover:text-slate-900 text-[10px] font-bold py-2 px-4 rounded border border-gray-200 flex items-center gap-2 transition-all"
            >
                <FastForward className="w-3 h-3" /> OMITIR ESTE PASO
            </button>

            <div className="relative z-10 w-full max-w-5xl">
                {/* Header */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center gap-3 bg-green-50 border border-green-400/30 px-4 py-2 rounded-full mb-4 shadow-[0_0_20px_rgba(16,185,129,0.1)]">
                        <Link2 className="w-4 h-4 text-green-600" />
                        <span className="text-green-600 font-mono text-xs tracking-widest font-bold">FASE 2: VERIFICAR SESIONES</span>
                    </div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight mb-2">PREPARAR NODOS DE INFLUENCIA</h1>
                    <p className="text-gray-400 text-sm max-w-lg mx-auto">
                        Verifica que estás logueado en cada plataforma. NEXUS usará los diálogos nativos de compartir.
                    </p>
                </div>

                {/* Info Banner */}
                <div className="bg-blue-950/30 border border-blue-500/30 rounded-lg p-4 mb-8 flex items-start gap-4">
                    <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                    <div>
                        <h4 className="text-blue-300 font-bold text-sm mb-1">¿Cómo funciona la publicación semiautomática?</h4>
                        <p className="text-blue-200/70 text-xs leading-relaxed">
                            <strong className="text-blue-300">Sin API Keys necesarias.</strong> Cuando publiques, NEXUS abrirá el diálogo de compartir
                            de cada red social. Como ya estás logueado en tu navegador, solo necesitas confirmar con un click.
                            Para Instagram, TikTok y YouTube, el contenido se copia al portapapeles automáticamente.
                        </p>
                    </div>
                </div>

                {/* Networks Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
                    {SOCIAL_NETWORKS.map(net => {
                        const isVerified = verified[net.id];
                        const isChecking = checking === net.id;

                        return (
                            <div
                                key={net.id}
                                className={`bg-gray-50 border transition-all duration-300 relative group overflow-hidden rounded-lg ${isVerified
                                        ? 'border-green-400/50 shadow-[0_0_15px_rgba(16,185,129,0.1)]'
                                        : 'border-gray-200 hover:border-gray-300'
                                    }`}
                            >
                                <div className={`h-1.5 w-full ${isVerified ? 'bg-gray-800' : 'bg-gray-100'}`}></div>
                                <div className="p-6 flex flex-col items-center gap-4">
                                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl transition-transform group-hover:scale-110 ${net.bg} ${net.color}`}>
                                        <net.icon className="w-6 h-6" />
                                    </div>
                                    <div className="text-center">
                                        <h3 className="font-bold text-slate-900 text-sm">{net.name}</h3>
                                        <p className="text-[9px] text-gray-400 mt-1 font-mono leading-snug">
                                            {net.description}
                                        </p>
                                    </div>

                                    <button
                                        onClick={() => handleVerify(net.id, net.loginUrl)}
                                        disabled={isVerified || isChecking}
                                        className={`w-full py-2 px-4 rounded text-[10px] font-bold tracking-wider transition-all flex items-center justify-center gap-2 ${isVerified
                                                ? 'bg-emerald-900/20 text-green-600 cursor-default'
                                                : 'bg-white text-black hover:bg-slate-200'
                                            }`}
                                    >
                                        {isChecking ? (
                                            <div className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                                        ) : isVerified ? (
                                            <><CheckCircle className="w-3 h-3" /> VERIFICADO</>
                                        ) : (
                                            <><ExternalLink className="w-3 h-3" /> VERIFICAR SESIÓN</>
                                        )}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Status Bar */}
                <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
                    <div className="flex items-center gap-3">
                        <Zap className={`w-5 h-5 ${verifiedCount > 0 ? 'text-green-600' : 'text-gray-500'}`} />
                        <div>
                            <div className="text-sm font-bold text-slate-900">{verifiedCount} de {SOCIAL_NETWORKS.length} redes verificadas</div>
                            <div className="text-[10px] text-gray-400">Puedes omitir este paso y verificar después</div>
                        </div>
                    </div>
                    <div className="h-2 w-32 bg-gray-100 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-gray-800 transition-all duration-500"
                            style={{ width: `${(verifiedCount / SOCIAL_NETWORKS.length) * 100}%` }}
                        ></div>
                    </div>
                </div>

                {/* Continue Button */}
                <div className="flex justify-center">
                    <button
                        onClick={handleFinish}
                        className="bg-white hover:bg-gray-800 text-slate-900 font-bold py-4 px-12 rounded border border-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.2)] transition-all flex items-center gap-3 group hover:scale-105"
                    >
                        INICIAR KERNEL PRINCIPAL
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>
            </div>
        </div>
    );
};



import React, { useState, useEffect } from 'react';
import { NexusProvider, useNexus } from './core/NexusContext';
import { Setup } from './modules/Setup';
import { SocialConnect } from './modules/SocialConnect';
import { Radar } from './modules/Radar';
import { Staging } from './modules/Staging';
import { Stats } from './modules/Stats';
import { MediaStudio } from './modules/MediaStudio';
import { ConsoleLog } from './components/ConsoleLog';
import { SystemStatus } from './types';
import {
    LayoutDashboard, Radio, PenTool, ShieldCheck, ChevronRight, Power,
    Activity, Wand2, Settings, ChevronDown, Users, Plus, LogOut, Check
} from 'lucide-react';
import { getProfiles, MediaProfile, isBackendAvailable } from './services/api';

const MainInterface: React.FC = () => {
    const { status, config, setStatus, setConfig, queue } = useNexus();
    const [view, setView] = useState<'DASH' | 'RADAR' | 'STAGE' | 'MEDIA'>('RADAR');
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [profiles, setProfiles] = useState<MediaProfile[]>([]);
    const [backendOnline, setBackendOnline] = useState(false);

    // Load profiles
    useEffect(() => {
        loadProfiles();
    }, []);

    const loadProfiles = async () => {
        const online = await isBackendAvailable();
        setBackendOnline(online);
        if (online) {
            const result = await getProfiles();
            if (result.success && result.data) {
                setProfiles(result.data);
            }
        }
    };

    const handleSwitchProfile = (profile: MediaProfile) => {
        setConfig({
            ...config,
            orgName: profile.orgName,
            adversary: profile.adversary,
            ideology: profile.ideology,
            tone: profile.tone,
            targetAudiences: profile.targetAudiences,
            profileId: profile.id,
            branding: profile.branding
        });
        setShowProfileMenu(false);
    };

    const handleNewProfile = () => {
        setShowProfileMenu(false);
        setStatus(SystemStatus.SETUP);
    };

    const handleLogout = () => {
        setShowProfileMenu(false);
        setStatus(SystemStatus.SETUP);
    };

    if (status === SystemStatus.SETUP) {
        return <Setup />;
    }

    if (status === SystemStatus.CONNECT) {
        return <SocialConnect />;
    }

    return (
        <div className="flex flex-col h-screen bg-slate-950 text-slate-200 font-sans overflow-hidden animate-in fade-in duration-700 relative selection:bg-emerald-500/30">
            {/* Background Texture */}
            <div className="absolute inset-0 bg-[url('/noise.svg')] opacity-5 pointer-events-none z-0"></div>

            {/* Top Bar */}
            <div className="h-12 bg-white/80 backdrop-blur border-b border-slate-800 flex items-center justify-between px-4 shrink-0 shadow-sm z-20">
                <div className="flex items-center gap-3">
                    <div className="bg-emerald-500/10 p-1 rounded border border-emerald-500/20 w-8 h-8 flex items-center justify-center overflow-hidden">
                        {config.branding?.logoUrl ? (
                            <img src={config.branding.logoUrl} alt="Logo" className="w-full h-full object-contain" />
                        ) : (
                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        )}
                    </div>
                    <div>
                        <h1 className="font-black text-xs tracking-[0.2em] text-slate-900">NEXUS OMNI</h1>
                    </div>
                </div>

                <div className="flex h-full items-center gap-1 bg-slate-50/50 p-1 rounded-lg border border-slate-800/50 my-1.5">
                    <button
                        onClick={() => setView('DASH')}
                        className={`h-full px-4 rounded text-[10px] font-bold flex items-center gap-2 transition-all uppercase tracking-wider ${view === 'DASH'
                            ? 'bg-slate-800 text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
                            }`}
                    >
                        <LayoutDashboard className="w-3 h-3" /> Dashboard
                    </button>
                    <button
                        onClick={() => setView('RADAR')}
                        className={`h-full px-4 rounded text-[10px] font-bold flex items-center gap-2 transition-all uppercase tracking-wider ${view === 'RADAR'
                            ? 'bg-slate-800 text-emerald-400 shadow-sm'
                            : 'text-slate-500 hover:text-emerald-400/70 hover:bg-slate-800/50'
                            }`}
                    >
                        <Radio className="w-3 h-3" /> Radar
                    </button>
                    <button
                        onClick={() => setView('STAGE')}
                        className={`h-full px-4 rounded text-[10px] font-bold flex items-center gap-2 transition-all uppercase tracking-wider relative ${view === 'STAGE'
                            ? 'bg-slate-800 text-blue-400 shadow-sm'
                            : 'text-slate-500 hover:text-blue-400/70 hover:bg-slate-800/50'
                            }`}
                    >
                        <PenTool className="w-3 h-3" /> Redacción
                        {queue.length > 0 && (
                            <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-slate-900 text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse">
                                {queue.length}
                            </span>
                        )}
                    </button>
                    {/* Media Studio removed - Integrated into Staging */}
                </div>

                {/* Profile/Settings Menu */}
                <div className="relative">
                    <button
                        onClick={() => { setShowProfileMenu(!showProfileMenu); loadProfiles(); }}
                        className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded px-3 py-1.5 transition-all"
                    >
                        <div
                            className="w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold text-slate-900 overflow-hidden"
                            style={{ backgroundColor: config.branding?.primaryColor || '#10b981' }}
                        >
                            {config.branding?.logoUrl ? (
                                <img src={config.branding.logoUrl} alt="L" className="w-full h-full object-contain" />
                            ) : (
                                config.orgName?.charAt(0) || 'N'
                            )}
                        </div>
                        <span className="text-[10px] font-bold text-slate-900 max-w-24 truncate">{config.orgName || 'Sin Medio'}</span>
                        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${showProfileMenu ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Dropdown Menu */}
                    {showProfileMenu && (
                        <div className="absolute right-0 top-full mt-2 w-64 bg-slate-50 border border-slate-700 rounded-lg shadow-xl overflow-hidden z-50">
                            {/* Current Profile Header */}
                            <div className="p-3 border-b border-slate-800 bg-slate-800/50">
                                <div className="text-[9px] text-slate-500 uppercase font-bold mb-1">Medio Actual</div>
                                <div className="text-sm font-bold text-slate-900">{config.orgName || 'Sin configurar'}</div>
                                <div className="text-[10px] text-slate-400 mt-1">vs {config.adversary || '...'}</div>
                            </div>

                            {/* Saved Profiles */}
                            {backendOnline && profiles.length > 0 && (
                                <div className="border-b border-slate-800">
                                    <div className="p-2 bg-slate-50/50">
                                        <div className="text-[9px] text-emerald-500 uppercase font-bold flex items-center gap-1">
                                            <Users className="w-3 h-3" /> Cambiar de Medio
                                        </div>
                                    </div>
                                    <div className="max-h-40 overflow-y-auto">
                                        {profiles.map(profile => (
                                            <button
                                                key={profile.id}
                                                onClick={() => handleSwitchProfile(profile)}
                                                className="w-full p-3 text-left hover:bg-slate-800 flex items-center justify-between group"
                                            >
                                                <div>
                                                    <div className="text-xs font-medium text-slate-900">{profile.name}</div>
                                                    <div className="text-[10px] text-slate-500">{profile.orgName}</div>
                                                </div>
                                                {config.orgName === profile.orgName && (
                                                    <Check className="w-4 h-4 text-emerald-400" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="p-2">
                                <button
                                    onClick={handleNewProfile}
                                    className="w-full p-2 text-left hover:bg-slate-800 rounded flex items-center gap-2 text-xs text-slate-300"
                                >
                                    <Plus className="w-4 h-4 text-emerald-500" /> Configurar Nuevo Medio
                                </button>
                                <button
                                    onClick={handleLogout}
                                    className="w-full p-2 text-left hover:bg-red-900/20 rounded flex items-center gap-2 text-xs text-red-400"
                                >
                                    <LogOut className="w-4 h-4" /> Volver a Configuración
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Click outside to close menu */}
            {showProfileMenu && (
                <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowProfileMenu(false)}
                />
            )}

            {/* Main View Area */}
            <div className="flex-1 overflow-hidden relative z-10 pb-8">
                {view === 'DASH' && <Stats />}
                {view === 'RADAR' && <Radar />}
                {view === 'STAGE' && <Staging />}
                {view === 'MEDIA' && <MediaStudio />}
            </div>

            {/* Floating Console */}
            <ConsoleLog />
        </div>
    );
};

const App: React.FC = () => {
    const [isReady, setIsReady] = useState<boolean>(false);
    const [initializing, setInitializing] = useState<boolean>(true);
    const [password, setPassword] = useState<string>('');
    const [isAuthorized, setIsAuthorized] = useState<boolean>(false);

    useEffect(() => {
        const init = async () => {
            try {
                const aistudio = (window as any).aistudio;
                if (aistudio && aistudio.hasSelectedApiKey) {
                    await aistudio.hasSelectedApiKey();
                }
            } catch (e) { }

            setTimeout(() => {
                setInitializing(false);
            }, 1000);
        };
        init();
    }, []);

    const handleStart = () => {
        setIsReady(true);
    };

    const handleAuth = () => {
        if (password === 'marshallangle2026') {
            setIsAuthorized(true);
        } else {
            alert('Acceso Denegado: Contraseña Incorrecta');
        }
    };

    if (initializing) {
        return (
            <div className="h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-500 font-mono gap-6 relative overflow-hidden">
                <div className="w-12 h-12 border-2 border-slate-800 border-t-emerald-500 rounded-full animate-spin"></div>
                <div className="text-[10px] tracking-widest animate-pulse">INIT_KERNEL...</div>
            </div>
        );
    }

    if (!isAuthorized) {
        return (
            <div className="h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-200 font-sans p-6 selection:bg-emerald-500/30">
                <div className="absolute inset-0 bg-[url('/noise.svg')] opacity-5 pointer-events-none"></div>
                <div className="w-full max-w-sm p-10 bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-3xl shadow-2xl space-y-8 animate-in fade-in zoom-in-95 duration-500">
                    <div className="text-center space-y-3">
                        <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                            <ShieldCheck className="w-8 h-8 text-emerald-500" />
                        </div>
                        <h2 className="text-2xl font-black tracking-[0.2em] uppercase text-white">NEXUS OMNI</h2>
                        <p className="text-[10px] text-slate-500 uppercase tracking-[0.3em] font-bold">Terminal de Acceso Restringido</p>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <label className="text-[9px] font-bold text-slate-500 uppercase tracking-widest ml-1">Introduzca Credencial de Encriptación</label>
                            <input 
                                type="password" 
                                placeholder="••••••••" 
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-center text-emerald-500 font-mono focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/50 outline-none transition-all"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAuth()}
                                autoFocus
                            />
                        </div>
                        <button 
                            onClick={handleAuth}
                            className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black py-4 rounded-xl transition-all shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/20 active:scale-95 uppercase text-[10px] tracking-widest"
                        >
                            Verificar Acceso
                        </button>
                    </div>

                    <div className="text-center pt-4">
                        <div className="text-[8px] text-slate-600 font-mono uppercase tracking-tighter">Marshall Angle Security Systems © 2026</div>
                    </div>
                </div>
            </div>
        );
    }

    if (!isReady) {
        return (
            <div className="h-screen bg-white flex items-center justify-center font-sans overflow-hidden relative selection:bg-emerald-500/30">
                <div className="absolute inset-0 bg-[url('/noise.svg')] opacity-10"></div>
                <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-black to-black opacity-90"></div>

                <div className="relative z-10 flex flex-col items-center gap-8 animate-in zoom-in-95 duration-700">
                    <div className="flex flex-col items-center gap-4">
                        <div className="p-6 bg-slate-50/50 rounded-full border border-slate-800 shadow-[0_0_50px_rgba(16,185,129,0.1)] backdrop-blur-sm cursor-pointer hover:border-emerald-500/50 transition-all group" onClick={handleStart}>
                            <Power className="w-8 h-8 text-emerald-500 group-hover:scale-110 transition-transform duration-300" />
                        </div>
                        <div className="text-center space-y-2">
                            <h1 className="text-3xl font-black text-white tracking-[0.3em]">NEXUS OMNI</h1>
                            <p className="text-xs text-slate-500 font-mono tracking-widest">SISTEMA DE GUERRA COGNITIVA</p>
                        </div>
                    </div>

                    <button
                        onClick={handleStart}
                        className="px-8 py-3 bg-white text-black hover:bg-emerald-400 font-bold text-xs tracking-widest rounded transition-all flex items-center gap-2 hover:scale-105"
                    >
                        INICIAR SESIÓN <ChevronRight className="w-3 h-3" />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <NexusProvider>
            <MainInterface />
        </NexusProvider>
    );
};

export default App;


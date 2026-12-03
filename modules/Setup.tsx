
import React, { useState, useEffect } from 'react';
import { useNexus } from '../core/NexusContext';
import {
    getProfiles, createProfile, deleteProfile, isBackendAvailable,
    MediaProfile
} from '../services/api';
import {
    Shield, Zap, Target, PenTool, Users, Crosshair, BrainCircuit,
    Mic2, FastForward, Save, FolderOpen, Trash2, Plus, Check, AlertCircle,
    Server, ServerOff, Image as ImageIcon, Camera, Palette, History
} from 'lucide-react';
import { uploadAsset } from '../services/api';

const IDEOLOGY_PRESETS = [
    { label: "LIBERAL", val: "Defendemos la libertad individual, el libre mercado y la propiedad privada. Odiamos el estatismo, los impuestos y la burocracia ineficiente." },
    { label: "ANTI-CORRUPCIÓN", val: "Nuestra prioridad es exponer la podredumbre del sistema. No toleramos falacias ni mentiras oficiales. Buscamos la verdad técnica y forense." },
    { label: "NACIONALISTA", val: "La soberanía nacional es lo primero. Protegemos lo nuestro frente a influencias extranjeras, ONGs globales o deuda externa." },
    { label: "POPULISTA", val: "La voz del pueblo contra las élites. Lenguaje sencillo, directo al corazón y al estómago. Nosotros contra ellos." }
];

const TONE_PRESETS = [
    { label: "CÍNICO / ÁCIDO", val: "Usa sarcasmo inteligente, ironía cruel y datos duros. Desprecia la incompetencia con humor negro. Estilo periodismo gonzo." },
    { label: "REALISMO URBANO", val: "Lenguaje de calle, directo, crudo. Sin eufemismos. Habla de precios, inseguridad y realidad tangible. Como una conversación en un bar." },
    { label: "SOLEMNE / TÉCNICO", val: "Tono de experto, analítico, frío pero devastador. Usa terminología económica o legal para destruir al oponente con autoridad." },
    { label: "AGRESIVO / ALERTA", val: "Ataque frontal. Frases cortas. Usa MAYÚSCULAS para énfasis. Genera sentido de urgencia y peligro inminente." }
];

const AUDIENCES = [
    { id: 'GENZ', label: 'GEN Z', sub: 'TikTok/Meme' },
    { id: 'MILLENNIAL', label: 'MILLENNIALS', sub: 'Instagram/X' },
    { id: 'BOOMER', label: 'BOOMERS', sub: 'Facebook/WhatsApp' },
    { id: 'TECH', label: 'ELITE ECONÓMICA', sub: 'Círculo Rojo' },
    { id: 'WORKER', label: 'CLASE MEDIA', sub: 'Padres de Familia' },
    { id: 'CORP', label: 'EMPRESARIOS', sub: 'Inversores/Dueños' }
];

export const Setup: React.FC = () => {
    const { config, setConfig, bootSystem, bypassSetup } = useNexus();

    // Form state
    const [profileName, setProfileName] = useState('');
    const [orgInput, setOrgInput] = useState('');
    const [advInput, setAdvInput] = useState('');
    const [ideologyInput, setIdeologyInput] = useState('');
    const [toneInput, setToneInput] = useState('');
    const [selectedAudiences, setSelectedAudiences] = useState<string[]>([]);

    // Branding state
    const [logoUrl, setLogoUrl] = useState('');
    const [primaryColor, setPrimaryColor] = useState('#10b981');
    const [isUploading, setIsUploading] = useState(false);

    // Saved profiles state
    const [savedProfiles, setSavedProfiles] = useState<MediaProfile[]>([]);
    const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
    const [loadingProfiles, setLoadingProfiles] = useState(true);
    const [backendOnline, setBackendOnline] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);

    // Load saved profiles on mount
    useEffect(() => {
        loadProfiles();
    }, []);

    const loadProfiles = async () => {
        setLoadingProfiles(true);
        const online = await isBackendAvailable();
        setBackendOnline(online);

        if (online) {
            const result = await getProfiles();
            if (result.success && result.data) {
                setSavedProfiles(result.data);
            }
        }
        setLoadingProfiles(false);
    };

    // Update config when form changes
    useEffect(() => {
        setConfig({
            ...config,
            orgName: orgInput,
            adversary: advInput,
            ideology: ideologyInput,
            tone: toneInput,
            targetAudiences: selectedAudiences,
            profileId: selectedProfileId || undefined,
            branding: {
                logoUrl,
                primaryColor
            }
        });
    }, [orgInput, advInput, ideologyInput, toneInput, selectedAudiences, logoUrl, primaryColor, selectedProfileId]);

    const toggleAudience = (id: string) => {
        if (selectedAudiences.includes(id)) {
            setSelectedAudiences(prev => prev.filter(x => x !== id));
        } else {
            setSelectedAudiences(prev => [...prev, id]);
        }
    };

    const loadProfile = (profile: MediaProfile) => {
        setSelectedProfileId(profile.id);
        setProfileName(profile.name);
        setOrgInput(profile.orgName);
        setAdvInput(profile.adversary);
        setIdeologyInput(profile.ideology);
        setToneInput(profile.tone);
        setSelectedAudiences(profile.targetAudiences || []);
        setLogoUrl(profile.branding?.logoUrl || '');
        setPrimaryColor(profile.branding?.primaryColor || '#10b981');
    };

    const handleSaveProfile = async () => {
        if (!profileName.trim()) {
            alert('Ingresa un nombre para el perfil');
            return;
        }

        setSaving(true);
        const result = await createProfile({
            name: profileName,
            orgName: orgInput,
            adversary: advInput,
            ideology: ideologyInput,
            tone: toneInput,
            targetAudiences: selectedAudiences,
            branding: {
                logoUrl,
                primaryColor
            }
        });

        if (result.success) {
            setSaveSuccess(true);
            setTimeout(() => setSaveSuccess(false), 2000);
            await loadProfiles();
        } else {
            alert('Error guardando perfil: ' + result.error);
        }
        setSaving(false);
    };

    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        const result = await uploadAsset(file);
        if (result.success && result.data) {
            setLogoUrl(result.data.url);
        } else {
            alert('Error al subir logo: ' + result.error);
        }
        setIsUploading(false);
    };

    const handleDeleteProfile = async (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('¿Eliminar este perfil?')) return;

        const result = await deleteProfile(id);
        if (result.success) {
            if (selectedProfileId === id) {
                setSelectedProfileId(null);
            }
            await loadProfiles();
        }
    };

    const clearForm = () => {
        setSelectedProfileId(null);
        setProfileName('');
        setOrgInput('');
        setAdvInput('');
        setIdeologyInput('');
        setToneInput('');
        setSelectedAudiences([]);
    };

    const isValid = orgInput.length > 2 && advInput.length > 2 && ideologyInput.length > 5 && toneInput.length > 3 && selectedAudiences.length > 0;

    return (
        <div className="h-full flex items-center justify-center bg-white p-4 relative overflow-hidden font-sans">
            <div className="absolute inset-0 bg-[linear-gradient(rgba(16,185,129,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.02)_1px,transparent_1px)] bg-[size:40px_40px]"></div>

            {/* DEV BYPASS BUTTON */}
            <button
                onClick={bypassSetup}
                className="absolute top-4 right-4 z-50 bg-gray-100 hover:bg-gray-200 text-gray-500 text-[10px] font-bold py-2 px-4 rounded border border-gray-200 flex items-center gap-2 transition-all hover:text-slate-900"
            >
                <FastForward className="w-3 h-3" /> OMITIR (MODO DEV)
            </button>

            <div className="w-full max-w-7xl bg-gray-50 border border-gray-200 rounded-xl shadow-md overflow-hidden flex flex-col md:flex-row h-[90vh] z-10">

                {/* LEFT PANEL - Saved Profiles */}
                <div className="md:w-1/4 bg-white border-r border-gray-200 flex flex-col">
                    <div className="p-4 border-b border-gray-200 bg-white">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-xs font-black text-green-600 uppercase tracking-widest flex items-center gap-2">
                                <FolderOpen className="w-4 h-4" /> Perfiles Guardados
                            </h2>
                            <div className={`flex items-center gap-1 text-[9px] ${backendOnline ? 'text-green-600' : 'text-red-500'}`}>
                                {backendOnline ? <Server className="w-3 h-3" /> : <ServerOff className="w-3 h-3" />}
                                {backendOnline ? 'ONLINE' : 'OFFLINE'}
                            </div>
                        </div>

                        <button
                            onClick={clearForm}
                            className="w-full py-2 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded text-xs text-slate-900 font-bold flex items-center justify-center gap-2"
                        >
                            <Plus className="w-3 h-3" /> NUEVO PERFIL
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar">
                        {loadingProfiles ? (
                            <div className="p-4 text-center text-gray-500 text-xs">
                                Cargando perfiles...
                            </div>
                        ) : !backendOnline ? (
                            <div className="p-4 text-center">
                                <AlertCircle className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
                                <p className="text-[10px] text-gray-400">
                                    Backend no disponible.<br />
                                    Ejecuta: <code className="text-yellow-400">cd server && npm run dev</code>
                                </p>
                            </div>
                        ) : savedProfiles.length === 0 ? (
                            <div className="p-4 text-center text-gray-500 text-xs">
                                No hay perfiles guardados
                            </div>
                        ) : (
                            savedProfiles.map(profile => (
                                <div
                                    key={profile.id}
                                    onClick={() => loadProfile(profile)}
                                    className={`p-4 border-b border-gray-200 cursor-pointer transition-all group ${selectedProfileId === profile.id
                                        ? 'bg-emerald-900/20 border-l-2 border-l-blue-500'
                                        : 'hover:bg-gray-50 border-l-2 border-l-transparent'
                                        }`}
                                >
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <div className="text-sm font-bold text-slate-900">{profile.name}</div>
                                            <div className="text-[10px] text-gray-400 mt-1">{profile.orgName}</div>
                                        </div>
                                        <button
                                            onClick={(e) => handleDeleteProfile(profile.id, e)}
                                            className="p-1 opacity-0 group-hover:opacity-100 hover:bg-red-900/20 text-gray-400 hover:text-red-500 rounded transition-all"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* MIDDLE PANEL - Preview */}
                <div className="md:w-1/4 bg-white border-r border-gray-200 p-6 flex flex-col relative z-10">
                    <div className="mb-6">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 bg-green-50 rounded border border-green-400/50 flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.2)] overflow-hidden">
                                {logoUrl ? (
                                    <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
                                ) : (
                                    <Shield className="w-5 h-5 text-green-600" />
                                )}
                            </div>
                            <div>
                                <h1 className="text-xl font-black text-slate-900 tracking-widest leading-none">NEXUS</h1>
                                <div className="text-[9px] text-emerald-600 font-mono tracking-widest mt-1">WAR ROOM CONFIG v10</div>
                            </div>
                        </div>
                    </div>

                    {/* Profile Name Input */}
                    <div className="mb-4">
                        <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block">Nombre del Perfil</label>
                        <input
                            type="text"
                            value={profileName}
                            onChange={e => setProfileName(e.target.value)}
                            placeholder="Ej: Medio Principal"
                            className="w-full bg-gray-50 border border-gray-200 rounded px-3 py-2 text-sm text-slate-900 focus:border-green-400 outline-none"
                        />
                    </div>

                    <div className="flex-1 space-y-4 overflow-y-auto pr-2 custom-scrollbar text-[10px] font-mono">
                        <div>
                            <span className="text-gray-400 block mb-1">AGENTE (NOSOTROS)</span>
                            <div className={`p-2 border rounded ${orgInput ? 'border-green-400/50 text-green-600 bg-emerald-900/10' : 'border-gray-200 text-slate-700'}`}>
                                {orgInput || "PENDIENTE"}
                            </div>
                        </div>
                        <div>
                            <span className="text-gray-400 block mb-1">ADVERSARIO (ELLOS)</span>
                            <div className={`p-2 border rounded ${advInput ? 'border-red-500/50 text-red-400 bg-red-900/10' : 'border-gray-200 text-slate-700'}`}>
                                {advInput || "PENDIENTE"}
                            </div>
                        </div>
                        <div>
                            <span className="text-gray-400 block mb-1">IDEOLOGÍA (FONDO)</span>
                            <div className={`p-2 border rounded h-16 overflow-hidden ${ideologyInput ? 'border-blue-500/50 text-blue-300' : 'border-gray-200 text-slate-700'}`}>
                                {ideologyInput || "Sin definir..."}
                            </div>
                        </div>
                        <div>
                            <span className="text-gray-400 block mb-1">TONO (FORMA)</span>
                            <div className={`p-2 border rounded ${toneInput ? 'border-purple-500/50 text-purple-300' : 'border-gray-200 text-slate-700'}`}>
                                {toneInput || "Sin definir..."}
                            </div>
                        </div>
                        <div>
                            <span className="text-gray-400 block mb-1">AUDIENCIAS ({selectedAudiences.length})</span>
                            <div className="flex flex-wrap gap-1">
                                {selectedAudiences.map(a => (
                                    <span key={a} className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">{a}</span>
                                ))}
                                {selectedAudiences.length === 0 && <span className="text-slate-700 italic">Ninguna</span>}
                            </div>
                        </div>
                    </div>

                    {/* Save Button */}
                    {backendOnline && (
                        <button
                            onClick={handleSaveProfile}
                            disabled={saving || !profileName.trim() || !isValid}
                            className="mt-4 w-full bg-gray-100 hover:bg-gray-200 disabled:bg-gray-50 disabled:text-slate-700 text-slate-900 font-bold py-3 rounded border border-gray-200 flex items-center justify-center gap-2"
                        >
                            {saving ? (
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : saveSuccess ? (
                                <><Check className="w-4 h-4 text-green-600" /> GUARDADO</>
                            ) : (
                                <><Save className="w-4 h-4" /> GUARDAR PERFIL</>
                            )}
                        </button>
                    )}

                    <button
                        onClick={bootSystem}
                        disabled={!isValid}
                        className="mt-3 w-full bg-white hover:bg-gray-800 disabled:bg-gray-50 disabled:text-slate-700 disabled:border-gray-200 text-slate-900 font-bold py-4 rounded border border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.2)] transition-all flex items-center justify-center gap-3"
                    >
                        <Zap className={`w-4 h-4 ${isValid ? 'text-yellow-300 fill-yellow-300' : ''}`} />
                        INICIAR SESIÓN
                    </button>
                </div>

                {/* RIGHT PANEL - Form */}
                <div className="md:w-1/2 bg-white/50 overflow-y-auto p-6 relative">
                    <div className="max-w-2xl mx-auto space-y-8">
                        <section>
                            <h3 className="text-green-600 font-bold text-xs uppercase tracking-[0.2em] mb-4 flex items-center gap-2 border-b border-gray-200 pb-2">
                                <Target className="w-4 h-4" /> 1. Actores del Conflicto
                            </h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-2 block">NOSOTROS (Agente)</label>
                                    <input
                                        type="text"
                                        className="w-full bg-white border border-gray-200 rounded p-3 text-slate-900 focus:border-green-400 outline-none"
                                        placeholder="Ej: La Verdad News"
                                        value={orgInput}
                                        onChange={e => setOrgInput(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 mb-2 block">ELLOS (Adversario)</label>
                                    <input
                                        type="text"
                                        className="w-full bg-white border border-gray-200 rounded p-3 text-slate-900 focus:border-red-500 outline-none"
                                        placeholder="Ej: El Presidente"
                                        value={advInput}
                                        onChange={e => setAdvInput(e.target.value)}
                                    />
                                </div>
                            </div>
                        </section>

                        <section>
                            <h3 className="text-green-600 font-bold text-xs uppercase tracking-[0.2em] mb-4 flex items-center gap-2 border-b border-gray-200 pb-2">
                                <BrainCircuit className="w-4 h-4" /> 2. Ideología y Principios (El Qué)
                            </h3>
                            <div className="flex gap-2 mb-3 overflow-x-auto pb-2 scrollbar-hide">
                                {IDEOLOGY_PRESETS.map((item, i) => (
                                    <button
                                        key={i}
                                        onClick={() => setIdeologyInput(item.val)}
                                        className="whitespace-nowrap bg-gray-50 border border-gray-200 hover:border-blue-500 px-3 py-1.5 rounded text-[10px] font-bold text-blue-300 transition-all"
                                    >
                                        {item.label}
                                    </button>
                                ))}
                            </div>
                            <textarea
                                className="w-full h-24 bg-white border border-gray-200 rounded p-4 text-sm text-gray-800 focus:border-black outline-none resize-none"
                                placeholder="Describe aquí lo que pensamos. Ej: Somos liberales, creemos en el individuo, odiamos la corrupción estatal y las mentiras..."
                                value={ideologyInput}
                                onChange={e => setIdeologyInput(e.target.value)}
                            />
                        </section>

                        <section>
                            <h3 className="text-green-600 font-bold text-xs uppercase tracking-[0.2em] mb-4 flex items-center gap-2 border-b border-gray-200 pb-2">
                                <Mic2 className="w-4 h-4" /> 3. Tono y Voz (El Cómo)
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                                {TONE_PRESETS.map((item, i) => (
                                    <button
                                        key={i}
                                        onClick={() => setToneInput(item.val)}
                                        className={`p-3 rounded border text-left transition-all ${toneInput === item.val
                                            ? 'bg-purple-900/20 border-purple-500 text-purple-300'
                                            : 'bg-gray-50 border-gray-200 text-gray-400 hover:border-slate-500'
                                            }`}
                                    >
                                        <div className="text-[10px] font-bold mb-1">{item.label}</div>
                                    </button>
                                ))}
                            </div>
                            <input
                                className="w-full bg-white border border-gray-200 rounded p-3 text-sm text-purple-200 focus:border-purple-500 outline-none"
                                placeholder="O define un tono personalizado..."
                                value={toneInput}
                                onChange={e => setToneInput(e.target.value)}
                            />
                        </section>

                        <section>
                            <h3 className="text-green-600 font-bold text-xs uppercase tracking-[0.2em] mb-4 flex items-center gap-2 border-b border-gray-200 pb-2">
                                <Users className="w-4 h-4" /> 4. Objetivos Demográficos (Multi-select)
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                {AUDIENCES.map(a => {
                                    const active = selectedAudiences.includes(a.id);
                                    return (
                                        <button
                                            key={a.id}
                                            onClick={() => toggleAudience(a.id)}
                                            className={`p-3 rounded border flex items-center justify-between transition-all group ${active
                                                ? 'bg-gray-100 border-green-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
                                                : 'bg-gray-50 border-gray-200 opacity-60 hover:opacity-100 hover:border-gray-300'
                                                }`}
                                        >
                                            <div className="text-left">
                                                <div className={`text-xs font-bold ${active ? 'text-slate-900' : 'text-gray-400'}`}>{a.label}</div>
                                                <div className="text-[9px] text-gray-500 font-mono">{a.sub}</div>
                                            </div>
                                            <div className={`w-3 h-3 rounded-full border ${active ? 'bg-gray-800 border-green-400' : 'border-gray-300'}`}></div>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section>
                            <h3 className="text-green-600 font-bold text-xs uppercase tracking-[0.2em] mb-4 flex items-center gap-2 border-b border-gray-200 pb-2">
                                <ImageIcon className="w-4 h-4" /> 5. Memoria de Medios y Marca
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <label className="text-xs font-bold text-gray-500 block">LOGO DE MARCA</label>
                                    <div className="flex items-center gap-4">
                                        <div className="w-20 h-20 bg-white border border-gray-200 rounded-lg flex items-center justify-center overflow-hidden relative group">
                                            {logoUrl ? (
                                                <img src={logoUrl} alt="Preview" className="w-full h-full object-contain" />
                                            ) : (
                                                <Camera className="w-6 h-6 text-slate-700" />
                                            )}
                                            {isUploading && (
                                                <div className="absolute inset-0 bg-gray-50 flex items-center justify-center">
                                                    <div className="w-5 h-5 border-2 border-green-400 border-t-transparent rounded-full animate-spin" />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <input
                                                type="file"
                                                id="logo-upload"
                                                className="hidden"
                                                accept="image/*"
                                                onChange={handleLogoUpload}
                                            />
                                            <label
                                                htmlFor="logo-upload"
                                                className="inline-block bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 px-4 py-2 rounded text-[10px] font-bold cursor-pointer transition-all"
                                            >
                                                {logoUrl ? 'CAMBIAR LOGO' : 'SUBIR LOGO'}
                                            </label>
                                            <p className="text-[9px] text-gray-500 mt-2 font-mono">JPG, PNG o SVG. Máx 5MB.</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <label className="text-xs font-bold text-gray-500 block">COLOR PRINCIPAL</label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="color"
                                            value={primaryColor}
                                            onChange={e => setPrimaryColor(e.target.value)}
                                            className="w-10 h-10 bg-transparent border-none cursor-pointer"
                                        />
                                        <div className="flex-1">
                                            <div className="text-[10px] text-gray-500 font-mono uppercase">{primaryColor}</div>
                                            <div className="w-full h-1 mt-1 rounded bg-gray-50 overflow-hidden">
                                                <div className="h-full" style={{ backgroundColor: primaryColor, width: '100%' }}></div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded flex items-center gap-3">
                                        <Palette className="w-4 h-4 text-gray-500" />
                                        <div className="text-[9px] text-gray-400 leading-tight">
                                            Este color se inyectará en los generadores de imagen y creatividades de marca.
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
};



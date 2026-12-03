
import { Platform } from '../types';

export const NOISE_PATTERNS = [
    'lotería', 'horóscopo', 'gana dinero', 'resumen del partido', 'goles',
    'farándula', 'reality', 'sorteo', 'casino', 'apuesta', 'sexo', 'xxx',
    'baila', 'reto', 'challenge'
];

export const PROXIES = [
    // Opción A: Cloud/Local Hybrid Proxy
    (url: string) => {
        const base = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
            ? 'http://localhost:3001/api'
            : '/api/nexus';
        return `${base}/rss?url=${encodeURIComponent(url)}`;
    }
];

export const PLATFORM_META: Record<Platform, { color: string, icon: string, query: string }> = {
    [Platform.WEB]: { color: 'text-slate-400', icon: 'Globe', query: '' },
    [Platform.X]: { color: 'text-slate-900', icon: 'Twitter', query: 'site:twitter.com OR site:x.com' },
    [Platform.FACEBOOK]: { color: 'text-blue-500', icon: 'Facebook', query: 'site:facebook.com' },
    [Platform.INSTAGRAM]: { color: 'text-pink-500', icon: 'Instagram', query: 'site:instagram.com' },
    [Platform.TIKTOK]: { color: 'text-teal-400', icon: 'Video', query: 'site:tiktok.com' },
    [Platform.YOUTUBE]: { color: 'text-red-500', icon: 'Youtube', query: 'site:youtube.com' }
};


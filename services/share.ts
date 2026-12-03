/**
 * NEXUS OMNI - Social Share Service
 * 
 * Publicación semiautomática usando diálogos nativos de compartir.
 * No requiere API keys - el usuario solo necesita estar logueado en sus redes.
 * 
 * Flujo:
 * 1. El contenido se prepara en la app
 * 2. Se abre un popup con el diálogo de compartir de cada red
 * 3. El usuario confirma y publica con un click
 */

import { Platform, NarrativePayload } from '../types';

// Configuración de URLs de compartir para cada plataforma
const SHARE_CONFIG: Record<Platform, {
    name: string;
    baseUrl: string;
    supportsDirectShare: boolean;
    buildUrl: (content: ShareContent) => string;
    instructions: string;
}> = {
    [Platform.X]: {
        name: 'X (Twitter)',
        baseUrl: 'https://twitter.com/intent/tweet',
        supportsDirectShare: true,
        buildUrl: ({ text }) => {
            const params = new URLSearchParams({ text: text.slice(0, 280) });
            return `https://twitter.com/intent/tweet?${params}`;
        },
        instructions: 'Se abrirá Twitter. Solo presiona "Postear" para publicar.'
    },
    [Platform.FACEBOOK]: {
        name: 'Facebook',
        baseUrl: 'https://www.facebook.com/sharer/sharer.php',
        supportsDirectShare: true,
        buildUrl: ({ text, url }) => {
            // Facebook solo acepta URLs, el texto va como quote
            const shareUrl = url || 'https://nexus-omni.local';
            const params = new URLSearchParams({
                u: shareUrl,
                quote: text.slice(0, 500)
            });
            return `https://www.facebook.com/sharer/sharer.php?${params}`;
        },
        instructions: 'Se abrirá Facebook. Puedes editar el texto antes de compartir.'
    },
    [Platform.INSTAGRAM]: {
        name: 'Instagram',
        baseUrl: 'https://www.instagram.com',
        supportsDirectShare: false,
        buildUrl: () => 'https://www.instagram.com',
        instructions: 'Instagram no permite compartir por URL. El texto se copiará al portapapeles. Abre Instagram y pégalo en una nueva publicación.'
    },
    [Platform.TIKTOK]: {
        name: 'TikTok',
        baseUrl: 'https://www.tiktok.com/upload',
        supportsDirectShare: false,
        buildUrl: () => 'https://www.tiktok.com/upload',
        instructions: 'TikTok no permite compartir por URL. El guión se copiará al portapapeles. Sube tu video y pega el texto como descripción.'
    },
    [Platform.YOUTUBE]: {
        name: 'YouTube',
        baseUrl: 'https://studio.youtube.com/channel/UC/videos/upload',
        supportsDirectShare: false,
        buildUrl: () => 'https://studio.youtube.com',
        instructions: 'YouTube requiere subir video. El guión se copiará al portapapeles para que lo uses como descripción.'
    },
    [Platform.WEB]: {
        name: 'Web',
        baseUrl: '',
        supportsDirectShare: false,
        buildUrl: () => '',
        instructions: 'Copia el contenido HTML para tu blog o sitio web.'
    }
};

interface ShareContent {
    text: string;
    url?: string;
    hashtags?: string[];
    imagePrompt?: string;
}

interface ShareResult {
    success: boolean;
    platform: Platform;
    message: string;
    windowOpened: boolean;
    copiedToClipboard: boolean;
}

/**
 * Copia texto al portapapeles
 */
export const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (e) {
        // Fallback para navegadores más viejos
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const success = document.execCommand('copy');
        document.body.removeChild(textarea);
        return success;
    }
};

/**
 * Abre un popup centrado en la pantalla
 */
const openPopup = (url: string, name: string, width = 600, height = 500): Window | null => {
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    return window.open(
        url,
        name,
        `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,scrollbars=yes,resizable=yes`
    );
};

/**
 * Comparte contenido en una plataforma específica
 */
export const shareToplatform = async (
    platform: Platform,
    content: ShareContent
): Promise<ShareResult> => {
    const config = SHARE_CONFIG[platform];

    if (!config) {
        return {
            success: false,
            platform,
            message: 'Plataforma no soportada',
            windowOpened: false,
            copiedToClipboard: false
        };
    }

    let windowOpened = false;
    let copiedToClipboard = false;

    // Siempre copiar al portapapeles como backup
    copiedToClipboard = await copyToClipboard(content.text);

    if (config.supportsDirectShare) {
        // Abrir diálogo de compartir nativo
        const shareUrl = config.buildUrl(content);
        const popup = openPopup(shareUrl, `share_${platform}`, 600, 500);
        windowOpened = popup !== null;
    } else {
        // Para plataformas sin share dialog, abrir la página de subir
        const url = config.buildUrl(content);
        if (url) {
            const popup = openPopup(url, `share_${platform}`, 1000, 700);
            windowOpened = popup !== null;
        }
    }

    return {
        success: windowOpened || copiedToClipboard,
        platform,
        message: config.instructions,
        windowOpened,
        copiedToClipboard
    };
};

/**
 * Prepara el contenido del payload para cada plataforma
 */
export const prepareContentForPlatform = (
    platform: Platform,
    payload: NarrativePayload
): ShareContent => {
    switch (platform) {
        case Platform.X:
            // Para Twitter, usar el primer tweet del thread
            return {
                text: payload.twitterThread[0] || payload.headline,
                hashtags: ['NEXUS']
            };

        case Platform.FACEBOOK:
            return {
                text: payload.facebookPost,
                url: undefined // Puede agregarse una URL si se genera
            };

        case Platform.INSTAGRAM:
            // Instagram no tiene share dialog, preparar para copiar
            return {
                text: payload.instagramPost,
                imagePrompt: payload.visualPrompt
            };

        case Platform.TIKTOK:
            return {
                text: payload.videoScript
            };

        case Platform.YOUTUBE:
            return {
                text: `${payload.headline}\n\n${payload.videoScript}\n\n#NEXUS`
            };

        case Platform.WEB:
            return {
                text: payload.articleHtml
            };

        default:
            return { text: payload.headline };
    }
};

/**
 * Publica el thread completo de Twitter (3 tweets)
 * Abre una ventana por cada tweet con delay
 */
export const shareTwitterThread = async (
    tweets: string[],
    delayMs = 2000
): Promise<ShareResult[]> => {
    const results: ShareResult[] = [];

    for (let i = 0; i < tweets.length; i++) {
        if (i > 0) {
            await new Promise(r => setTimeout(r, delayMs));
        }

        const result = await shareToplatform(Platform.X, { text: tweets[i] });
        results.push(result);
    }

    return results;
};

/**
 * Obtiene las instrucciones para una plataforma
 */
export const getShareInstructions = (platform: Platform): string => {
    return SHARE_CONFIG[platform]?.instructions || 'Plataforma no configurada';
};

/**
 * Verifica si la plataforma soporta compartir directo
 */
export const supportsDirectShare = (platform: Platform): boolean => {
    return SHARE_CONFIG[platform]?.supportsDirectShare || false;
};

export { SHARE_CONFIG };

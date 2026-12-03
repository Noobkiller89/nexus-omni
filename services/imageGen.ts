/**
 * NEXUS OMNI - AI Image Generation Service
 * 
 * Genera imágenes usando diferentes APIs de IA:
 * - Gemini Imagen (Google)
 * - Abre generadores externos (Midjourney, DALL-E, Leonardo)
 * 
 * Flujo semiautomático similar a share.ts
 */

import { GoogleGenAI } from "@google/genai";

// Configuración de generadores externos
const IMAGE_GENERATORS = {
    midjourney: {
        name: 'Midjourney',
        url: 'https://www.midjourney.com/imagine',
        buildUrl: (prompt: string) => `https://www.midjourney.com/imagine?prompt=${encodeURIComponent(prompt)}`,
        instructions: 'Abre Discord y pega el prompt en el canal de Midjourney'
    },
    dalle: {
        name: 'DALL-E 3',
        url: 'https://chat.openai.com/?model=gpt-4',
        buildUrl: () => 'https://chat.openai.com/?model=gpt-4',
        instructions: 'Pide a ChatGPT que genere la imagen con DALL-E'
    },
    leonardo: {
        name: 'Leonardo.AI',
        url: 'https://app.leonardo.ai/ai-generations',
        buildUrl: (prompt: string) => `https://app.leonardo.ai/ai-generations?prompt=${encodeURIComponent(prompt)}`,
        instructions: 'Se abrirá Leonardo.AI. Pega o ajusta el prompt y genera.'
    },
    ideogram: {
        name: 'Ideogram',
        url: 'https://ideogram.ai/t/explore',
        buildUrl: () => 'https://ideogram.ai/t/explore',
        instructions: 'Se abrirá Ideogram. Pega el prompt y genera.'
    },
    stable_diffusion: {
        name: 'Stable Diffusion (Clipdrop)',
        url: 'https://clipdrop.co/stable-diffusion',
        buildUrl: () => 'https://clipdrop.co/stable-diffusion',
        instructions: 'Se abrirá Clipdrop. Pega el prompt y genera gratis.'
    }
};

export type ImageGeneratorId = keyof typeof IMAGE_GENERATORS;

interface GeneratedImage {
    url: string;
    base64?: string;
    prompt: string;
    generator: string;
    timestamp: number;
}

interface ImageGenerationResult {
    success: boolean;
    image?: GeneratedImage;
    error?: string;
    externalUrl?: string;
    copiedToClipboard?: boolean;
}

/**
 * Copia al portapapeles
 */
const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
};

/**
 * Abre popup centrado
 */
const openPopup = (url: string, name: string, width = 1200, height = 800): Window | null => {
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;
    return window.open(url, name, `width=${width},height=${height},left=${left},top=${top}`);
};

/**
 * Genera imagen usando el Backend (Gemini/Pollinations Proxy)
 * Fixes CORS and protects API keys
 */
export const generateWithGemini = async (prompt: string): Promise<ImageGenerationResult> => {
    try {
        const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
        const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
        const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

        console.log(`[ImageGen] Llamando al backend: ${API_BASE}/ai/image`);
        
        const response = await fetch(`${API_BASE}/ai/image`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error || `Error del servidor: ${response.status}`);
        }

        return await response.json();
    } catch (e: any) {
        console.error('[ImageGen] Error de red/backend:', e.message);
        return {
            success: false,
            error: `Error al conectar con el servidor: ${e.message}`
        };
    }
};

/**
 * Utilidad RPA: Pega una imagen del portapapeles del sistema en el navegador remoto activo.
 * Requiere que el backend use PowerShell para manipular el clipboard de Windows.
 */
export const pasteImageViaRPA = async (platform: string, localPath?: string, threadTweets?: string[]): Promise<any> => {
    try {
        const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
        const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';
        const API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : '/api';

        const response = await fetch(`${API_BASE}/browser/paste`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ platform, localPath, threadTweets })
        });

        return await response.json();
    } catch (e: any) {
        return { success: false, error: e.message };
    }
};

/**
 * Abre un generador externo con el prompt preparado
 */
export const openExternalGenerator = async (
    generatorId: ImageGeneratorId,
    prompt: string
): Promise<ImageGenerationResult> => {
    const generator = IMAGE_GENERATORS[generatorId];

    if (!generator) {
        return {
            success: false,
            error: 'Generador no encontrado'
        };
    }

    // Copiar prompt al portapapeles
    const copied = await copyToClipboard(prompt);

    // Construir URL y abrir
    const url = generator.buildUrl(prompt);
    const popup = openPopup(url, `img_gen_${generatorId}`);

    return {
        success: popup !== null || copied,
        externalUrl: url,
        copiedToClipboard: copied,
        error: !popup ? 'No se pudo abrir la ventana. El prompt se copió al portapapeles.' : undefined
    };
};

/**
 * Formatea un prompt para Midjourney
 */
export const formatMidjourneyPrompt = (
    basePrompt: string,
    options: {
        aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3';
        version?: '5.2' | '6.0' | '6.1';
        style?: 'raw' | 'scenic' | 'expressive';
        quality?: number;
    } = {}
): string => {
    const { aspectRatio = '16:9', version = '6.1', style, quality } = options;

    let prompt = `/imagine prompt: ${basePrompt}`;

    prompt += ` --ar ${aspectRatio}`;
    prompt += ` --v ${version}`;

    if (style) prompt += ` --style ${style}`;
    if (quality) prompt += ` --q ${quality}`;

    return prompt;
};

/**
 * Formatea un prompt para DALL-E
 */
export const formatDallePrompt = (basePrompt: string): string => {
    return `Create an image: ${basePrompt}. Make it photorealistic and high quality.`;
};

/**
 * Obtiene la lista de generadores disponibles
 */
export const getAvailableGenerators = () => {
    return Object.entries(IMAGE_GENERATORS).map(([id, gen]) => ({
        id: id as ImageGeneratorId,
        ...gen
    }));
};

/**
 * Obtiene las instrucciones para un generador
 */
export const getGeneratorInstructions = (generatorId: ImageGeneratorId): string => {
    return IMAGE_GENERATORS[generatorId]?.instructions || 'Generador no configurado';
};

export { IMAGE_GENERATORS };

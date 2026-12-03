/**
 * NEXUS OMNI - WordPress Publishing Service
 * 
 * Integración con WordPress REST API v2 (WordPress.com Premium / WordPress.org)
 * Permite publicar artículos completos directamente desde el módulo de Redacción.
 * 
 * Auth: Application Passwords (WordPress 5.6+ / WordPress.com Premium)
 * Endpoint base: https://tu-sitio.com/wp-json/wp/v2/
 */

export interface WordPressConfig {
    siteUrl: string;         // e.g. "https://luz-de-america.com"
    username: string;        // WordPress username
    appPassword: string;     // Application Password (NOT tu contraseña normal)
}

export interface WordPressCategory {
    id: number;
    name: string;
    slug: string;
    count: number;
}

export interface WordPressPublishPayload {
    title: string;
    content: string;         // HTML content
    status: 'draft' | 'publish' | 'pending' | 'private';
    categories?: number[];   // Category IDs
    tags?: number[];         // Tag IDs
    featuredMediaId?: number; // Uploaded media ID
    excerpt?: string;
    slug?: string;
}

export interface WordPressPublishResult {
    success: boolean;
    postId?: number;
    postUrl?: string;
    editUrl?: string;
    error?: string;
}

export interface WordPressMediaResult {
    success: boolean;
    mediaId?: number;
    mediaUrl?: string;
    error?: string;
}

/**
 * Construye el header de autenticación Basic Auth con Application Password
 */
const buildAuthHeader = (username: string, appPassword: string): string => {
    const token = btoa(`${username}:${appPassword}`);
    return `Basic ${token}`;
};

/**
 * Valida la conexión con el sitio WordPress y verifica credenciales
 */
export const testWordPressConnection = async (config: WordPressConfig): Promise<{ success: boolean; siteName?: string; error?: string }> => {
    try {
        const apiBase = `${config.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2`;

        // Verificar que la API REST esté disponible
        const res = await fetch(`${apiBase}/users/me`, {
            headers: {
                'Authorization': buildAuthHeader(config.username, config.appPassword),
                'Content-Type': 'application/json',
            }
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return {
                success: false,
                error: err.message || `HTTP ${res.status}: Credenciales incorrectas o API no disponible`
            };
        }

        const user = await res.json();

        // Obtener nombre del sitio
        const siteRes = await fetch(`${config.siteUrl.replace(/\/$/, '')}/wp-json`);
        const siteData = await siteRes.json().catch(() => ({}));

        return {
            success: true,
            siteName: siteData.name || user.name || config.siteUrl
        };
    } catch (e: any) {
        return { success: false, error: `Error de conexión: ${e.message}` };
    }
};

/**
 * Obtiene las categorías disponibles del sitio WordPress
 */
export const getWordPressCategories = async (config: WordPressConfig): Promise<WordPressCategory[]> => {
    try {
        const apiBase = `${config.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2`;
        const res = await fetch(`${apiBase}/categories?per_page=50&orderby=count&order=desc`, {
            headers: {
                'Authorization': buildAuthHeader(config.username, config.appPassword),
            }
        });

        if (!res.ok) return [];

        const categories = await res.json();
        return categories.map((cat: any) => ({
            id: cat.id,
            name: cat.name,
            slug: cat.slug,
            count: cat.count,
        }));
    } catch {
        return [];
    }
};

/**
 * Sube una imagen a la Biblioteca de Medios de WordPress
 * Acepta URL de imagen (base64 o http) y la sube al servidor
 */
export const uploadImageToWordPress = async (
    config: WordPressConfig,
    imageUrl: string,
    filename: string = 'nexus-omni-image.jpg'
): Promise<WordPressMediaResult> => {
    try {
        const apiBase = `${config.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2`;

        // Convertir URL/base64 a Blob
        let blob: Blob;
        if (imageUrl.startsWith('data:')) {
            // Base64 data URL
            const [header, data] = imageUrl.split(',');
            const mimeMatch = header.match(/:(.*?);/);
            const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
            const binary = atob(data);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            blob = new Blob([bytes], { type: mime });
        } else {
            // Fetch imagen desde URL
            const imgRes = await fetch(imageUrl);
            blob = await imgRes.blob();
        }

        const formData = new FormData();
        formData.append('file', blob, filename);

        const res = await fetch(`${apiBase}/media`, {
            method: 'POST',
            headers: {
                'Authorization': buildAuthHeader(config.username, config.appPassword),
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
            body: formData
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return { success: false, error: err.message || `Error al subir imagen: ${res.status}` };
        }

        const media = await res.json();
        return {
            success: true,
            mediaId: media.id,
            mediaUrl: media.source_url,
        };
    } catch (e: any) {
        return { success: false, error: `Error al subir imagen: ${e.message}` };
    }
};

/**
 * Publica un artículo completo en WordPress
 * Opcionalmente sube la imagen destacada primero
 */
export const publishToWordPress = async (
    config: WordPressConfig,
    payload: WordPressPublishPayload
): Promise<WordPressPublishResult> => {
    try {
        const apiBase = `${config.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2`;

        const body: Record<string, any> = {
            title: payload.title,
            content: payload.content,
            status: payload.status,
            excerpt: payload.excerpt || '',
        };

        if (payload.categories && payload.categories.length > 0) {
            body.categories = payload.categories;
        }
        if (payload.tags && payload.tags.length > 0) {
            body.tags = payload.tags;
        }
        if (payload.featuredMediaId) {
            body.featured_media = payload.featuredMediaId;
        }
        if (payload.slug) {
            body.slug = payload.slug;
        }

        const res = await fetch(`${apiBase}/posts`, {
            method: 'POST',
            headers: {
                'Authorization': buildAuthHeader(config.username, config.appPassword),
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(body)
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            return {
                success: false,
                error: err.message || `Error al publicar: HTTP ${res.status}`
            };
        }

        const post = await res.json();
        return {
            success: true,
            postId: post.id,
            postUrl: post.link,
            editUrl: `${config.siteUrl.replace(/\/$/, '')}/wp-admin/post.php?post=${post.id}&action=edit`,
        };
    } catch (e: any) {
        return { success: false, error: `Error al publicar en WordPress: ${e.message}` };
    }
};

/**
 * Crea o busca tags por nombre y devuelve sus IDs
 */
export const ensureWordPressTags = async (
    config: WordPressConfig,
    tagNames: string[]
): Promise<number[]> => {
    try {
        const apiBase = `${config.siteUrl.replace(/\/$/, '')}/wp-json/wp/v2`;
        const ids: number[] = [];

        for (const name of tagNames.slice(0, 10)) {
            try {
                // Intentar buscar el tag existente
                const searchRes = await fetch(
                    `${apiBase}/tags?search=${encodeURIComponent(name)}&per_page=1`,
                    { headers: { 'Authorization': buildAuthHeader(config.username, config.appPassword) } }
                );
                const existing = await searchRes.json();

                if (existing.length > 0) {
                    ids.push(existing[0].id);
                } else {
                    // Crear el tag si no existe
                    const createRes = await fetch(`${apiBase}/tags`, {
                        method: 'POST',
                        headers: {
                            'Authorization': buildAuthHeader(config.username, config.appPassword),
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ name })
                    });
                    if (createRes.ok) {
                        const tag = await createRes.json();
                        ids.push(tag.id);
                    }
                }
            } catch { /* skip failing tags */ }
        }

        return ids;
    } catch {
        return [];
    }
};

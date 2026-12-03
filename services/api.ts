/**
 * NEXUS OMNI - Backend API Service
 * 
 * Connects frontend to the Express backend for persistent storage
 */

const viteBackendUrl = import.meta.env.VITE_BACKEND_URL;
const cleanBackendUrl = viteBackendUrl ? viteBackendUrl.replace(/\/$/, '') : '';

// LOCAL_API is for Browser/RPA actions (always local)
const LOCAL_API_BASE = cleanBackendUrl ? `${cleanBackendUrl}/api` : 'http://localhost:3001/api';

// CLOUD_API is for Profiles/Archives (relative to current host in production)
const CLOUD_API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? LOCAL_API_BASE
    : '/api/nexus';

// Default for CRUD
const API_BASE = CLOUD_API_BASE;

export interface MediaProfile {
    id: string;
    name: string;
    orgName: string;
    adversary: string;
    ideology: string;
    tone: string;
    targetAudiences: string[];
    branding?: {
        logoUrl?: string;
        primaryColor?: string;
        secondaryColor?: string;
        assets?: { name: string, url: string }[];
    };
    createdAt: string;
    updatedAt: string;
}

export interface PublishedPost {
    id: string;
    profileId: string;
    content: string;
    platform: string;
    mediaUrl?: string;
    publishedAt: string;
}

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
}

/**
 * Fetch wrapper with error handling
 */
async function apiFetch<T>(
    endpoint: string,
    options?: RequestInit
): Promise<ApiResponse<T>> {
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'x-nexus-key': 'marshall-nexus-secure-2026',
                ...options?.headers,
            },
        });

        if (!response.ok) {
            const error = await response.json();
            return { success: false, error: error.error || `HTTP ${response.status}` };
        }

        const data = await response.json();
        return { success: true, data };
    } catch (e: any) {
        console.error('API Error:', e);
        return {
            success: false,
            error: e.message || 'Error de conexión. ¿Está corriendo el backend?'
        };
    }
}

// ==============================
// PROFILES API
// ==============================

/**
 * Get all saved media profiles
 */
export async function getProfiles(): Promise<ApiResponse<MediaProfile[]>> {
    return apiFetch<MediaProfile[]>('/profiles');
}

/**
 * Get a specific profile by ID
 */
export async function getProfile(id: string): Promise<ApiResponse<MediaProfile>> {
    return apiFetch<MediaProfile>(`/profiles/${id}`);
}

/**
 * Create a new media profile
 */
export async function createProfile(
    profile: Omit<MediaProfile, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ApiResponse<MediaProfile>> {
    return apiFetch<MediaProfile>('/profiles', {
        method: 'POST',
        body: JSON.stringify(profile),
    });
}

/**
 * Update an existing profile
 */
export async function updateProfile(
    id: string,
    profile: Partial<MediaProfile>
): Promise<ApiResponse<MediaProfile>> {
    return apiFetch<MediaProfile>(`/profiles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(profile),
    });
}

/**
 * Delete a profile
 */
export async function deleteProfile(id: string): Promise<ApiResponse<{ success: boolean }>> {
    return apiFetch<{ success: boolean }>(`/profiles/${id}`, {
        method: 'DELETE',
    });
}

// ==============================
// SESSION API
// ==============================

export interface ActiveSession {
    profileId: string;
    startedAt: string;
    config: any;
}

/**
 * Get current active session
 */
export async function getActiveSession(): Promise<ApiResponse<ActiveSession | null>> {
    return apiFetch<ActiveSession | null>('/session');
}

/**
 * Set active session (select a profile)
 */
export async function setActiveSession(
    profileId: string,
    config?: any
): Promise<ApiResponse<ActiveSession>> {
    return apiFetch<ActiveSession>('/session', {
        method: 'POST',
        body: JSON.stringify({ profileId, config }),
    });
}

/**
 * Clear active session
 */
export async function clearSession(): Promise<ApiResponse<{ success: boolean }>> {
    return apiFetch<{ success: boolean }>('/session', {
        method: 'DELETE',
    });
}

// ==============================
// POSTS & ASSETS API
// ==============================

/**
 * Save a newly published post to memory
 */
export async function savePost(post: Omit<PublishedPost, 'id' | 'publishedAt'>): Promise<ApiResponse<PublishedPost>> {
    return apiFetch<PublishedPost>('/posts', {
        method: 'POST',
        body: JSON.stringify(post),
    });
}

/**
 * Get all published posts (post history)
 */
export async function getPosts(): Promise<ApiResponse<PublishedPost[]>> {
    return apiFetch<PublishedPost[]>('/posts');
}

// ==============================
// CONTENT ARCHIVE API
// Full-package persistent memory
// ==============================

export interface ContentArchiveSource {
    headline: string;
    url: string;
    platform: string;
    snippet: string;
}

export interface ContentArchiveMedia {
    images: string[];      // URLs of saved/generated images
    videoUrl?: string;     // URL if video was generated
}

export interface ContentArchiveContent {
    headline: string;
    article: string;       // Full HTML article
    tweets: string[];      // Full tweet thread array
    facebook: string;
    instagram: string;
    videoScript: string;
    visualPrompt: string;
}

export type ArchiveStatus = 'draft' | 'approved' | 'published';

export interface ContentArchive {
    id: string;
    profileId: string;
    orgName: string;
    adversary: string;
    source: ContentArchiveSource;
    content: ContentArchiveContent;
    media: ContentArchiveMedia;
    status: ArchiveStatus;
    publishedPlatforms: string[];
    createdAt: string;
    updatedAt: string;
}

/**
 * Save a complete content package to the archive
 */
export async function saveArchive(
    archive: Omit<ContentArchive, 'id' | 'createdAt' | 'updatedAt'>
): Promise<ApiResponse<ContentArchive>> {
    return apiFetch<ContentArchive>('/archive', {
        method: 'POST',
        body: JSON.stringify(archive),
    });
}

/**
 * Get all archived content packages, optionally filtered by profileId
 */
export async function getArchives(profileId?: string): Promise<ApiResponse<ContentArchive[]>> {
    const query = profileId ? `?profileId=${encodeURIComponent(profileId)}` : '';
    return apiFetch<ContentArchive[]>(`/archive${query}`);
}

/**
 * Update archive record (e.g. mark as published, add a platform)
 */
export async function updateArchive(
    id: string,
    patch: Partial<ContentArchive>
): Promise<ApiResponse<ContentArchive>> {
    return apiFetch<ContentArchive>(`/archive/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
    });
}

/**
 * Delete an archive record
 */
export async function deleteArchive(id: string): Promise<ApiResponse<{ success: boolean }>> {
    return apiFetch<{ success: boolean }>(`/archive/${id}`, {
        method: 'DELETE',
    });
}

/**
 * Upload a brand asset or logo
 */
export async function uploadAsset(file: File): Promise<ApiResponse<{ url: string }>> {
    const formData = new FormData();
    formData.append('asset', file);

    try {
        const response = await fetch(`${API_BASE}/upload`, {
            method: 'POST',
            body: formData,
        });

        if (!response.ok) {
            const error = await response.json();
            return { success: false, error: error.error || `HTTP ${response.status}` };
        }

        const data = await response.json();
        return { success: true, data };
    } catch (e: any) {
        return { success: false, error: e.message || 'Error de subida' };
    }
}

// ==============================
// HEALTH CHECK
// ==============================

export interface HealthStatus {
    status: string;
    timestamp: string;
    profiles: number;
}

/**
 * Check if backend is running
 */
export async function checkHealth(): Promise<ApiResponse<HealthStatus>> {
    return apiFetch<HealthStatus>('/health');
}

/**
 * Check if backend is available
 */
export async function isBackendAvailable(): Promise<boolean> {
    const result = await checkHealth();
    return result.success;
}

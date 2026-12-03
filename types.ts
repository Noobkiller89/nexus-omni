
export enum Platform {
  WEB = 'WEB',
  X = 'X',
  FACEBOOK = 'FACEBOOK',
  INSTAGRAM = 'INSTAGRAM',
  TIKTOK = 'TIKTOK',
  YOUTUBE = 'YOUTUBE'
}

export enum SystemStatus {
  SETUP = 'OFFLINE_SETUP',
  CONNECT = 'SOCIAL_CONNECT',
  ONLINE = 'ONLINE_ACTIVE',
  LOCKED = 'LOCKED'
}

export interface IntelItem {
  id: string;
  source: Platform;
  timestamp: string;
  rawDate: number;
  headline: string;
  snippet: string;
  url: string;
  author: string;
  viralityScore: number;
  // Métricas Avanzadas V2
  indignationScore: number; // 0-100
  cognitiveThreat: number; // 0-100 (Calculado basado en palabras gatillo + viralidad)
  sentiment: 'NEG' | 'POS' | 'NEU';
  semanticTags: string[]; // Palabras clave detectadas
  tokens: number; // Costo computacional estimado
}

export interface StrategicConfig {
  profileId?: string;
  orgName: string;
  adversary: string;
  ideology: string;
  tone: string;
  targetAudiences: string[];
  branding?: {
    logoUrl?: string;
    primaryColor?: string;
  };
}

export interface NarrativePayload {
  headline: string;
  articleHtml: string;
  twitterThread: string[];
  facebookPost: string;
  instagramPost: string;
  visualPrompt: string;
  videoScript: string;
}

export interface LogEntry {
  id: string;
  time: string;
  level: 'INFO' | 'WARN' | 'CRIT' | 'SYS' | 'SUCCESS';
  module: string;
  text: string;
}

export interface PublishedPost {
  id: string;
  profileId: string;
  platform: string;
  content: string;
  mediaUrl?: string;
  publishedAt: string;
}
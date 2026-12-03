
import { IntelItem, Platform } from '../types';
import { PROXIES, NOISE_PATTERNS } from '../lib/constants';

// --- DICCIONARIO TÁCTICO RECALIBRADO V2.2 ---
const TRIGGER_WORDS = {
    HIGH_INDIGNATION: [
        'asesinato', 'muerte', 'crisis', 'corrupción', 'escándalo', 'robo', 
        'violación', 'guerra', 'caos', 'estafa', 'mentira', 'traición', 
        'sangre', 'víctima', 'impunidad', 'narco', 'sicario', 'terrorismo', 
        'secuestro', 'vacuna', 'extorsión', 'femicidio', 'masacre',
        'fmi', 'banco mundial', 'riesgo país', 'quiebra', 'colapso', 'apagón'
    ],
    MEDIUM_INDIGNATION: [
        'protesta', 'paro', 'conflicto', 'polémica', 'acusación', 'error', 
        'falla', 'pérdida', 'caída', 'alerta', 'urgente', 'denuncia', 'viral', 
        'deuda', 'déficit', 'inflación', 'subida', 'recorte', 'ajuste',
        'desempleo', 'pobreza', 'precarización', 'hambre', 'miseria',
        'racionamiento', 'tarifazo', 'paquetazo', 'juicio', 'cárcel'
    ],
    POSITIVE: [
        'logro', 'éxito', 'gana', 'triunfo', 'récord', 'avance', 'solución', 
        'paz', 'acuerdo', 'beneficio', 'inaugura', 'superávit', 'medalla'
    ],
    ENTITIES: [
        'gobierno', 'presidente', 'policía', 'militares', 'asamblea', 'banco', 
        'hospital', 'escuela', 'juez', 'fiscalía', 'noboa', 'correa', 'lasso', 
        'usa', 'china', 'unión europea', 'cne', 'iess', 'municipio'
    ]
};

const cleanText = (html: string) => {
    if (!html) return "";
    const div = document.createElement('div');
    div.innerHTML = html;
    let text = (div.textContent || div.innerText || "")
        .replace(/View full coverage.*/gi, '')
        .replace(/Ver cobertura completa.*/gi, '')
        // Preservar signos de puntuación clave para contexto
        .replace(/&nbsp;/g, ' ')
        .trim();
    
    // Capturamos hasta 1500 caracteres para asegurar máximo contexto a la IA
    return text.length > 1500 ? text.substring(0, 1497) + '...' : text;
};

const isNoise = (text: string) => {
    if (!text) return true;
    const lower = text.toLowerCase();
    return NOISE_PATTERNS.some(pattern => lower.includes(pattern));
};

// --- MOTOR HEURÍSTICO V2.2 (Data-Driven Priority) ---
const analyzeHeuristics = (text: string): { score: number, sentiment: 'NEG' | 'POS' | 'NEU', tags: string[], threat: number } => {
    const lower = text.toLowerCase();
    
    let score = 40 + Math.floor(Math.random() * 20); 
    let sentiment: 'NEG' | 'POS' | 'NEU' = 'NEU';
    const tags: string[] = [];
    let threatBase = 10;

    // DETECCION DE DATOS DUROS (NUEVO): Si hay números con %, $, o años, sube la relevancia
    const hasData = /\d+(\.\d+)?%|\$\d+|202[4-9]/.test(text);
    if (hasData) {
        score += 10;
        threatBase += 5;
        tags.push('DATA_DETECTED');
    }

    // 1. Detección de Indignación
    TRIGGER_WORDS.HIGH_INDIGNATION.forEach(w => {
        if (lower.includes(w)) {
            score += 30;
            threatBase += 25;
            if(!tags.includes(w)) tags.push(w.toUpperCase());
        }
    });
    TRIGGER_WORDS.MEDIUM_INDIGNATION.forEach(w => {
        if (lower.includes(w)) {
            score += 15;
            threatBase += 15;
            if(!tags.includes(w)) tags.push(w.toUpperCase());
        }
    });
    TRIGGER_WORDS.POSITIVE.forEach(w => {
        if (lower.includes(w)) {
            score -= 10;
            threatBase -= 5;
            if(!tags.includes(w)) tags.push(w.toUpperCase());
        }
    });
    
    // 2. Entidades
    TRIGGER_WORDS.ENTITIES.forEach(w => {
        if (lower.includes(w)) {
             if(!tags.includes(w)) tags.push(w.toUpperCase());
        }
    });

    // 3. Sentimiento
    if (score > 60) sentiment = 'NEG';
    else if (score < 30) sentiment = 'POS';
    
    // Override Económico
    if (lower.includes('fmi') || lower.includes('banco mundial') || lower.includes('riesgo país')) {
        score = Math.max(score, 80);
        sentiment = 'NEG';
        if(!tags.includes('ECONOMÍA')) tags.push('ECONOMÍA');
    }

    return {
        score: Math.min(Math.max(score, 10), 99),
        sentiment,
        tags: tags.slice(0, 6),
        threat: Math.floor(Math.min(Math.max(threatBase + (Math.random() * 20), 15), 99))
    };
};

const parseRSSJSON = (data: any, platform: Platform): IntelItem[] => {
    if (data.status !== 'ok' || !data.items) return [];
    
    return data.items.map((item: any) => {
        const title = item.title || "";
        const snippet = cleanText(item.description);
        const metrics = analyzeHeuristics(title + " " + snippet);

        return {
            id: `SIG-${Date.now()}-${Math.floor(Math.random()*10000)}`,
            source: platform,
            timestamp: new Date(item.pubDate).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'}),
            rawDate: new Date(item.pubDate).getTime(),
            headline: title,
            snippet: snippet,
            url: item.link,
            author: item.author || item.guid || "Unknown",
            viralityScore: Math.floor(Math.random() * 60) + 40,
            indignationScore: metrics.score,
            sentiment: metrics.sentiment,
            semanticTags: metrics.tags,
            cognitiveThreat: metrics.threat,
            tokens: Math.floor((title.length + snippet.length) / 4)
        };
    }).filter((i: IntelItem) => !isNoise(i.headline));
};

const parseXML = (xmlText: string, platform: Platform): IntelItem[] => {
    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xmlText, "text/xml");
        const items = Array.from(doc.querySelectorAll("item"));
        
        return items.map((item) => {
            const title = item.querySelector("title")?.textContent || "Señal Encriptada";
            const descriptionHtml = item.querySelector("description")?.textContent || "";
            const snippet = cleanText(descriptionHtml);
            const dateStr = item.querySelector("pubDate")?.textContent || new Date().toISOString();
            const metrics = analyzeHeuristics(title + " " + snippet);

            return {
                id: `SIG-${Date.now()}-${Math.floor(Math.random()*10000)}`,
                source: platform,
                timestamp: new Date(dateStr).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'}),
                rawDate: new Date(dateStr).getTime(),
                headline: title,
                snippet: snippet,
                url: item.querySelector("link")?.textContent || "",
                author: item.querySelector("source")?.textContent || "Unknown",
                viralityScore: Math.floor(Math.random() * 60) + 40,
                indignationScore: metrics.score,
                sentiment: metrics.sentiment,
                semanticTags: metrics.tags,
                cognitiveThreat: metrics.threat,
                tokens: Math.floor((title.length + snippet.length) / 4)
            };
        }).filter(i => !isNoise(i.headline));
    } catch (e) {
        console.error("XML Parse Error", e);
        return [];
    }
};

export const captureSignals = async (query: string, platform: Platform, dork: string): Promise<{ items: IntelItem[], error?: string }> => {
    // Se fuerza la búsqueda reciente (when:2d) para que la IA tenga datos frescos
    const fullQuery = encodeURIComponent(`${query} ${dork} when:2d`);
    const rssTarget = `https://news.google.com/rss/search?q=${fullQuery}&hl=es-419&gl=EC&ceid=EC:es-419`;
    let lastError = "";

    for (let i = 0; i < PROXIES.length; i++) {
        const proxyUrl = PROXIES[i](rssTarget);
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000); // Timeout extendido a 8s
            const response = await fetch(proxyUrl, { 
                signal: controller.signal,
                headers: {
                    'x-nexus-key': 'marshall-nexus-secure-2026'
                }
            });
            clearTimeout(timeoutId);

            if (!response.ok) {
                lastError = `Status ${response.status}`;
                continue;
            }

            const text = await response.text();
            let items: IntelItem[] = [];
            
            if (text.trim().startsWith('{')) {
                const json = JSON.parse(text);
                items = parseRSSJSON(json, platform);
            } else if (text.includes('<rss') || text.includes('<feed') || text.includes('<?xml')) {
                items = parseXML(text, platform);
            }

            if (items.length > 0) return { items };
            else lastError = "Empty Response";

        } catch (e: any) {
            lastError = e.message;
        }
    }
    return { items: [], error: lastError || "NO_SIGNAL" };
};


import { GoogleGenAI } from "@google/genai";
import { IntelItem, NarrativePayload, StrategicConfig } from '../types';

// Instrucción de Sistema - MARZO 2026
const SYSTEM_INSTRUCTION = `
Eres un periodista de opinión top y estratega digital experto.
REGLAS:
1. CITACIÓN: Menciona fuentes reales basándote en los datos iniciales proporcionados.
2. FORMATO DE SALIDA: Debes responder EXCLUSIVAMENTE en formato JSON válido. No incluyas explicaciones fuera del JSON.
`;

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function retryOperation<T>(operation: () => Promise<T>, retries = 3, backoff = 1000): Promise<T> {
    try { return await operation(); } 
    catch (error: any) {
        if (retries > 0 && (error.status === 503 || error.status === 429)) {
            await delay(backoff);
            return retryOperation(operation, retries - 1, backoff * 2);
        }
        throw error;
    }
}

/**
 * Extrae y parsea JSON de una cadena de texto, manejando bloques de código markdown si existen.
 */
function parseFlexibleJson(text: string): any {
    try {
        // 1. Limpieza básica
        let cleaned = text.replace(/```json\n?|```/g, '').trim();
        
        // 2. Intentar parsear directo
        try { return JSON.parse(cleaned); } catch (e) {}

        // 3. Extraer contenido entre llaves (incluso si está cortado)
        const first = cleaned.indexOf('{');
        const last = cleaned.lastIndexOf('}');
        
        if (first !== -1) {
            let jsonCandidate = (last !== -1 && last > first) 
                ? cleaned.substring(first, last + 1)
                : cleaned.substring(first);

            // 4. Intentar cerrar JSON si está truncado (heurística simple)
            if (last === -1 || last < first) {
                // Si no hay cierre, intentamos cerrar comillas y llaves
                if (jsonCandidate.split('"').length % 2 === 0) jsonCandidate += '"';
                jsonCandidate += '\n}';
            }

            try {
                return JSON.parse(jsonCandidate);
            } catch (inner) {
                // 5. Último recurso: Reparación manual agresiva para artículos truncados
                try {
                    // Si el error es por fin inesperado, cerramos lo que falte
                    const repaired = jsonCandidate + '" }';
                    return JSON.parse(repaired);
                } catch (final) {
                    console.error("JSON parse failed after all attempts:", final);
                }
            }
        }
        return null;
    } catch (e) {
        return null;
    }
}

const getBaseConfig = () => ({
    systemInstruction: SYSTEM_INSTRUCTION
    // tools: [{ googleSearch: {} }] // Removed to avoid 429 quota errors in free tier
    // Eliminamos responseMimeType porque entra en conflicto con tools
});

export const synthesizeNarrative = async (
    intel: IntelItem,
    config: StrategicConfig,
    extraContext: string
): Promise<NarrativePayload | null> => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!apiKey) return null;

    const ai = new GoogleGenAI({ apiKey });
    const model = "gemini-3.1-flash-lite"; 

    const prompt = `
REALIZA UNA INVESTIGACIÓN COMPLETA SOBRE: "${intel.headline}"
DATOS INICIALES: ${intel.snippet}
${extraContext ? `ENFOQUE: ${extraContext}` : ''}
MEDIO/ORGANIZACIÓN: ${config.orgName || 'Medio de comunicación'}
TONO: ${config.tone || 'periodístico, objetivo y contundente'}

DEVUELVE EL RESULTADO EN ESTE FORMATO JSON (sin markdown exterior, solo JSON puro):
{
  "headline": "Titular impactante y periodístico (máx 90 caracteres)",
  "articleHtml": "Artículo completo en HTML SEMÁNTICO con esta estructura OBLIGATORIA:\\n<p><strong>LEAD:</strong> Párrafo inicial con el hecho más importante (quién, qué, cuándo, dónde). Mínimo 3 oraciones.</p>\\n<h2>Subtítulo de sección descriptivo</h2>\\n<p>Desarrollo del contexto con datos y cifras reales. Cita textual de fuentes si aplica.</p>\\n<h2>Otro subtítulo relevante</h2>\\n<p>Análisis o antecedentes. Usa <strong>negritas</strong> para datos clave y <em>cursiva</em> para términos técnicos.</p>\\n<blockquote>Cita textual de un actor relevante entre comillas — Nombre, cargo</blockquote>\\n<h3>Impacto y perspectivas</h3>\\n<ul><li>Punto clave 1</li><li>Punto clave 2</li><li>Punto clave 3</li></ul>\\n<p>Párrafo de cierre con proyecciones o conclusión.</p>\\nMÍNIMO 600 palabras. USAR SIEMPRE h2/h3 para subtítulos, p para párrafos, strong para negritas, blockquote para citas textuales, ul/li para listas.",
  "twitterThread": ["Tweet 1 (máx 280 chars, con datos del lead)", "Tweet 2 con dato de impacto", "Tweet 3 con contexto", "Tweet 4 con cita o reacción", "Tweet 5 con conclusión + hashtags"],
  "facebookPost": "Post de Facebook completo con emojis, párrafos cortos y llamada a la acción",
  "instagramPost": "Caption de Instagram con emojis, hashtags al final. Máx 2200 chars",
  "visualPrompt": "Descripción en inglés para generar imagen: photorealistic news photo, [describe la escena clave de la noticia], professional journalism photography, high detail, 4k",
  "videoScript": "Guión para video narrado TTS: empieza con gancho de atención, desarrolla los puntos clave, cierra con reflexión. Máx 90 segundos de narración."
}
`;

    try {
        const result = await retryOperation(async () => {
            return await ai.models.generateContent({
                model,
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                config: {
                    ...getBaseConfig(),
                    maxOutputTokens: 8192
                }
            });
        });

        const raw = result.text || "{}";
        return parseFlexibleJson(raw);
    } catch (e: any) {
        console.error("Synthesize Error:", e.message);
        return null;
    }
};

export const refineContent = async (
    currentContent: NarrativePayload,
    feedback: string
): Promise<NarrativePayload | null> => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!apiKey) return null;

    const ai = new GoogleGenAI({ apiKey });
    const model = "gemini-3.1-flash-lite";

    const prompt = `
CONTENIDO ACTUAL: ${JSON.stringify(currentContent)}
PETICIÓN DE CAMBIOS: "${feedback}"

Devuelve el JSON actualizado con el MISMO FORMATO.
REGLAS CRÍTICAS:
1. DEBES mantener, rellenar y actualizar todos y cada uno de los campos del JSON anterior: "headline", "articleHtml", "twitterThread", "facebookPost", "instagramPost", "visualPrompt", "videoScript". NINGÚN campo debe quedar vacío, recortado o con texto genérico como "No generado".
2. Adapta todos los textos (incluyendo redes sociales, prompts visuales y guiones) para mantener coherencia con el nuevo enfoque de la petición de cambios.
3. El campo "articleHtml" DEBE mantener HTML semántico completo:
- <h2> para subtítulos de sección, <h3> para subsecciones
- <p> para párrafos, <strong> para negritas, <em> para cursivas
- <blockquote> para citas textuales, <ul><li> para listas
- Mínimo 600 palabras en el artículo
Devuelve SOLO el JSON, sin markdown exterior.
`;


    try {
        const result = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
                ...getBaseConfig(),
                maxOutputTokens: 8192
            }
        });
        const raw = result.text || "{}";
        return parseFlexibleJson(raw);
    } catch (e: any) { return null; }
};

export const refineManualTopic = async (
    topic: string,
    config: StrategicConfig
): Promise<{ headline: string, snippet: string } | null> => {
    const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
    if (!apiKey) return null;

    const ai = new GoogleGenAI({ apiKey });
    const model = "gemini-3.1-flash-lite";

    const prompt = `
INVESTIGA EL TEMA: "${topic}"
DEVUELVE ESTE JSON:
{
  "headline": "Titular de impacto",
  "snippet": "Resumen detallado con datos reales encontrados"
}
`;

    try {
        const result = await ai.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
        });
        const raw = result.text || "{}";
        return parseFlexibleJson(raw);
    } catch (e: any) { 
        console.error("Refine Manual Error:", e.message);
        return null; 
    }
};

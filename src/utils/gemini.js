const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();

const DEFAULT_MODELS = ['gemini-3.8-flash'];

export function getGeminiModels() {
  const raw = (import.meta.env.VITE_GEMINI_MODELS || import.meta.env.GEMINI_MODELS || '').trim();
  if (!raw) return DEFAULT_MODELS;

  const parsed = raw
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return parsed.length > 0 ? parsed : DEFAULT_MODELS;
}

function parseJsonResponse(rawText = '') {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  const startIdx = cleaned.indexOf('{');
  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
  }
  return JSON.parse(cleaned);
}

export async function callGeminiJson(prompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('VITE_GEMINI_API_KEY is missing in your .env file.');
  }

  const models = getGeminiModels();
  const errors = [];
  let hitBusyStatus = false;

  for (const model of models) {
    const url = `[https://generativelanguage.googleapis.com/v1beta/models/$](https://generativelanguage.googleapis.com/v1beta/models/$){encodeURIComponent(model)}:generateContent?key=${GEMINI_API_KEY}`;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          errors.push(`[${model}] HTTP ${res.status}: ${errText}`);

          if (res.status === 404) {
            break;
          }

          if ([429, 500, 502, 503, 504].includes(res.status)) {
            hitBusyStatus = true;
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 1200));
              continue;
            }
          }
          break;
        }

        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        return { parsed: parseJsonResponse(text), model };
      } catch (err) {
        errors.push(`[${model}] ${err.message}`);
        break;
      }
    }
  }

  const prefix = hitBusyStatus
    ? 'Online AI models are temporarily busy. Please try again.'
    : 'Could not reach any configured Gemini model.';

  throw new Error(`${prefix} (${errors.join(' | ')})`);
}
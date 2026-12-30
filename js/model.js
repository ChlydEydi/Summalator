import { parseReply } from './text.js';

export const SERVICES = {
  gemini: { label: 'Google Gemini', model: 'gemini-3.8-flash', base: 'https://generativelanguage.googleapis.com/v1beta' },
  openai: { label: 'OpenAI-compatible', model: '', base: 'https://api.openai.com/v1' },
};

function explain(status, detail) {
  if (/api key|api_key/i.test(detail) && status < 500) return 'The API key was not accepted. Check it in Settings.';
  if (status === 401 || status === 403) return 'This API key is not allowed to use that model. Check Settings.';
  if (status === 404) return 'That model was not found. Check the model name in Settings.';
  if (status === 413) return 'This file is too large to send in one go.';
  if (status === 429) return 'The usage limit for this key has been reached. Wait a minute and try again.';
  if (status >= 500) return 'The service is busy right now. Try again in a moment.';
  return `The service refused the request (${status}). ${detail}`.trim();
}

async function post(url, headers, body, signal) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Could not reach the service. Check your connection and the address in Settings.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(explain(res.status, data?.error?.message || data?.[0]?.error?.message || ''));
    err.status = res.status;
    throw err;
  }
  return data;
}

const base64 = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = () => reject(new Error('The image could not be read.'));
  reader.readAsDataURL(blob);
});

async function askGemini(settings, prompt, image, signal) {
  const parts = [{ text: prompt }];
  if (image) parts.unshift({ inlineData: { mimeType: image.type, data: await base64(image) } });
  const data = await post(
    `${settings.base}/models/${encodeURIComponent(settings.model)}:generateContent`,
    { 'x-goog-api-key': settings.key },
    { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } },
    signal,
  );
  const answer = data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('');
  if (!answer) throw new Error('The service would not answer for this file.');
  return answer;
}

async function askOpenAI(settings, prompt, image, signal) {
  const content = image
    ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:${image.type};base64,${await base64(image)}` } }]
    : prompt;
  const body = { model: settings.model, messages: [{ role: 'user', content }], response_format: { type: 'json_object' } };
  const url = `${settings.base.replace(/\/+$/, '')}/chat/completions`;
  const headers = settings.key ? { Authorization: `Bearer ${settings.key}` } : {};
  let data;
  try {
    data = await post(url, headers, body, signal);
  } catch (err) {
    if (err.status !== 400) throw err;
    // Some local servers do not know response_format.
    delete body.response_format;
    data = await post(url, headers, body, signal);
  }
  const answer = data.choices?.[0]?.message?.content;
  if (!answer) throw new Error('The service would not answer for this file.');
  return answer;
}

export async function ask(settings, prompt, { image, signal } = {}) {
  const send = settings.service === 'gemini' ? askGemini : askOpenAI;
  return parseReply(await send(settings, prompt, image, signal));
}

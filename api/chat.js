module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { apiKey, model, messages, systemPrompt } = req.body || {};
    if (!apiKey) {
      return res.status(400).json({ error: 'يرجى إضافة مفتاح API من الإعدادات أولاً.' });
    }

    const cleanKey = apiKey.trim();

    if (!cleanKey.startsWith('sk-or-')) {
      let geminiModel = (model || 'gemini-3.8-flash').trim();
      geminiModel = geminiModel.replace(/^models\//i, '').replace(/\s+/g, '-').toLowerCase();
      if (geminiModel.includes('/')) geminiModel = 'gemini-3.8-flash';

      const contents = (Array.isArray(messages) ? messages : []).map((m) => {
        const parts = [];
        if (typeof m.content === 'string') {
          parts.push({ text: m.content });
        } else if (Array.isArray(m.content)) {
          for (const item of m.content) {
            if (item.type === 'text' && item.text) {
              parts.push({ text: item.text });
            } else if (item.type === 'image_url' && item.image_url?.url) {
              const match = item.image_url.url.match(/^data:(.*?);base64,(.*)$/);
              if (match) {
                parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
              }
            }
          }
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts
        };
      });

      const payload = {
        contents,
        generationConfig: { maxOutputTokens: 1024 }
      };
      if (systemPrompt) {
        payload.systemInstruction = { parts: [{ text: systemPrompt }] };
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok) {
        return res.status(response.status).json({
          error: `[${geminiModel}] ${data?.error?.message || 'حدث خطأ من Google Gemini.'}`
        });
      }

      const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || 'لم يصل رد من النموذج.';
      return res.status(200).json({ reply });
    }

    const finalMessages = [];
    if (systemPrompt) finalMessages.push({ role: 'system', content: systemPrompt });
    if (Array.isArray(messages)) finalMessages.push(...messages);

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cleanKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://manhwa-pro.vercel.app',
        'X-Title': 'Manhwa-Pro'
      },
      body: JSON.stringify({
        model: model || 'openrouter/free',
        messages: finalMessages
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || 'حدث خطأ من OpenRouter، تأكد من المفتاح واسم النموذج.'
      });
    }

    const reply = data?.choices?.[0]?.message?.content || 'لم يصل رد من النموذج.';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'خطأ في السيرفر.' });
  }
};

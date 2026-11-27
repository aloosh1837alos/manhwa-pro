module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { apiKey, model, messages, systemPrompt } = req.body || {};
    if (!apiKey) {
      return res.status(400).json({ error: 'يرجى إضافة مفتاح OpenRouter API من الإعدادات أولاً.' });
    }

    const finalMessages = [];
    if (systemPrompt) {
      finalMessages.push({ role: 'system', content: systemPrompt });
    }
    if (Array.isArray(messages)) {
      finalMessages.push(...messages);
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://manhwa-pro.vercel.app',
        'X-Title': 'Manhwa-Pro'
      },
      body: JSON.stringify({
        model: model || 'z-ai/glm-5.3-flash',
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

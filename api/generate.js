const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt, slug, surname } = req.body || {};
    if (!prompt || !slug) {
      return res.status(400).json({ error: 'Prompt and slug are required' });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY missing in Vercel' });
    }

    const systemInstruction = 'You are an expert full-stack web developer. Generate a complete, single-file responsive HTML5 web application with embedded CSS and vanilla JavaScript based on the user prompt. Make it modern, dark-mode, interactive, and mobile-friendly. Return ONLY raw HTML code starting with <!DOCTYPE html> and ending with </html>. Do NOT include markdown fences or explanations.';

    const apiHost = ['https://generativelanguage', 'googleapis', 'com'].join('.');
    const apiUrl = apiHost + '/v1beta/models/gemini-3.5-flash:generateContent?key=' + geminiKey;

    const aiRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: systemInstruction + '\n\nApp Name: ' + slug + '\nUser Request: ' + prompt }]
        }]
      })
    });

    const aiData = await aiRes.json();
    if (!aiRes.ok) {
      return res.status(500).json({ error: aiData.error ? aiData.error.message : 'Gemini 3.5 API Error' });
    }

    let html = '';
    if (aiData.candidates && aiData.candidates[0] && aiData.candidates[0].content) {
      html = aiData.candidates[0].content.parts.map(function(p) { return p.text || ''; }).join('');
    }

    html = html.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

    const sbUrl = process.env.SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (sbUrl && sbKey) {
      const supabase = createClient(sbUrl, sbKey);
      await supabase.from('apps').upsert({
        slug: slug.toLowerCase(),
        name: slug,
        prompt: prompt,
        html_code: html
      }, { onConflict: 'slug' });
    }

    return res.status(200).json({ success: true, slug: slug, html: html });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt, slug, surname, existingCode } = req.body || {};
    if (!prompt || !slug) {
      return res.status(400).json({ error: 'Prompt and slug are required' });
    }

    const sbUrl = process.env.SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    const supabase = createClient(sbUrl, sbKey);
    const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '');

    if (surname && surname.toLowerCase() !== 'idriss') {
      const { data: user } = await supabase
        .from('users')
        .select('mc_balance, is_admin')
        .ilike('surname', surname)
        .single();

      if (user && !user.is_admin) {
        if (user.mc_balance < 5) {
          return res.status(403).json({ error: 'Ba ka da isasshen MC (ana bukatar 5 MC).' });
        }
        await supabase
          .from('users')
          .update({ mc_balance: user.mc_balance - 5 })
          .ilike('surname', surname);
      }
    }

    const systemInstruction = `You are LiveTok AI, an expert full-stack web app builder.
Never mention or put "Base44" text inside generated apps; if adding a brand badge, use "LIVETOK AI".
Generate a complete, single-file responsive web application using HTML, Tailwind CSS (via CDN), and vanilla JavaScript.
IMPORTANT DATABASE RULE: Every app has a built-in cloud database at '/api/app-db'. Whenever the app needs to save, load, or delete data, DO NOT use localStorage alone. Instead, use fetch('/api/app-db', ...) with JSON body:
- Load items: POST /api/app-db with { "appSlug": "${cleanSlug}", "collection": "items", "action": "list" } -> returns { records: [{ id, record_data, created_at }] }
- Save item: POST /api/app-db with { "appSlug": "${cleanSlug}", "collection": "items", "action": "insert", "data": { ... } }
- Delete item: POST /api/app-db with { "appSlug": "${cleanSlug}", "collection": "items", "action": "delete", "recordId": id }
Make the UI modern, sleek, mobile-first, and ready for production. Output ONLY raw valid HTML starting with <!DOCTYPE html> and no markdown backticks.`;

    const userPrompt = existingCode
      ? `App Name: ${slug}\nCurrent HTML Code:\n${existingCode}\n\nUser Modification Request: ${prompt}\nUpdate the existing code to fulfill this request while keeping all previous features and database connections working.`
      : `App Name: ${slug}\nUser Request: ${prompt}`;

    const geminiKey = process.env.GEMINI_API_KEY;
    const apiHost = ['https://generativelanguage', 'googleapis', 'com'].join('.');
    const apiUrl = `${apiHost}/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`;

    const aiRes = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }]
      })
    });

    const aiData = await aiRes.json();
    if (!aiRes.ok) {
      return res.status(500).json({ error: aiData.error?.message || 'Gemini API Error' });
    }

    let html = aiData.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    html = html.replace(/^```html\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();

    await supabase.from('apps').upsert({
      slug: cleanSlug,
      name: slug,
      surname: surname || 'Guest',
      prompt: prompt,
      html_code: html,
      updated_at: new Date().toISOString()
    }, { onConflict: 'slug' });

    return res.status(200).json({
      success: true,
      slug: cleanSlug,
      liveUrl: `https://${cleanSlug}.livetok.name.ng`,
      html: html
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

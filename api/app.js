const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  const { id, slug } = req.query;
  const host = req.headers.host || '';
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
  );

  let targetSlug = slug || id;

  if (!targetSlug && host.endsWith('.livetok.name.ng') && host !== 'www.livetok.name.ng') {
    targetSlug = host.replace('.livetok.name.ng', '').toLowerCase();
  }

  if (!targetSlug) {
    return res.status(400).send('<h1>App Slug Required</h1>');
  }

  try {
    const { data: app, error } = await supabase
      .from('apps')
      .select('html_code, name')
      .eq('slug', targetSlug.toLowerCase())
      .single();

    if (error || !app) {
      return res.status(404).send(`<h1>404 - App "${targetSlug}" Not Found</h1>`);
    }

    const quantumSecret = process.env.BUILDTOK_QUANTUM_SECRET || 'buildtok-quantum-secret-2026';
    const quantumProof = crypto.createHmac('sha512', quantumSecret).update(app.html_code).digest('hex');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-Buildtok-Quantum-Proof', quantumProof.slice(0, 64));

    return res.status(200).send(app.html_code);
  } catch (err) {
    return res.status(500).send('Server Security Error');
  }
};

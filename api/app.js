import crypto from 'crypto';

export default async function handler(req, res) {
  const { id } = req.query;
  const host = req.headers.host || '';
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const quantumSecret = process.env.BUILDTOK_QUANTUM_SECRET || 'buildtok-quantum-secret-2026';

  const mainDomain = ['buildtok', 'vercel', 'app'].join('.');
  let queryUrl = '';

  if (id) {
    queryUrl = `${supabaseUrl}/rest/v1/projects?id=eq.${encodeURIComponent(id)}&select=code,name`;
  } else if (host && host !== mainDomain && !host.includes('localhost')) {
    queryUrl = `${supabaseUrl}/rest/v1/projects?custom_domain=eq.${encodeURIComponent(host)}&select=code,name`;
  } else {
    return res.status(400).send('App ID or custom domain required');
  }

  try {
    const response = await fetch(queryUrl, {
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`
      }
    });
    const projects = await response.json();

    if (!projects || !projects.length || !projects[0].code) {
      return res.status(404).send('<h1>404 - App Not Found</h1>');
    }

    const appCode = projects[0].code;

    // Hatimin Bitcoin Double SHA-256 & Quantum HMAC Proof
    const pass1 = crypto.createHash('sha256').update(appCode).digest('hex');
    const btcSeal = crypto.createHash('sha256').update(pass1).digest('hex');
    const quantumProof = crypto.createHmac('sha512', quantumSecret).update(btcSeal).digest('hex');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Buildtok-BTC-Hash', btcSeal);
    res.setHeader('X-Buildtok-Quantum-Proof', quantumProof.slice(0, 64));

    return res.status(200).send(appCode);
  } catch (error) {
    return res.status(500).send('Server Security Error');
  }
}

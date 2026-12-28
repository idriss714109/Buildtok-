import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt, currentCode } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const quantumSecret = process.env.BUILDTOK_QUANTUM_SECRET || 'buildtok-quantum-secret-2026';

    if (!apiKey) {
      return res.status(500).json({ error: 'Missing Gemini API key' });
    }

    // 1. Tabbatar da ainihin mai asusu ta hanyar JWT Token (Zero-Trust Auth)
    const authHeader = req.headers.authorization || '';
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Unauthorized: Missing Security Token' });
    }

    const authCheck = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${token}`
      }
    });
    if (!authCheck.ok) {
      return res.status(403).json({ error: 'Forbidden: Invalid Session' });
    }
    const authUser = await authCheck.json();
    const userId = authUser.id;

    // 2. Duba yawan credits (MC) na mai amfani
    const userRes = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}&select=credits`, {
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`
      }
    });
    const users = await userRes.json();
    if (!users.length || users[0].credits < 5) {
      return res.status(402).json({ error: 'Insufficient MC credits' });
    }

    // 3. Umarnin tsaro ga Gemini AI
    const systemInstruction = `
You are Buildtok AI Engine. Build a complete, modern, single-file HTML/CSS/JS web application.
CRITICAL SECURITY RULES:
- Never use eval(), document.write(), or unsafe innerHTML with raw user input.
- Use \`window.BuildtokQuantum.hash(text)\` and \`window.BuildtokQuantum.encrypt(text, password)\` whenever handling passwords, user secrets, or sensitive records inside the app.
- Return ONLY raw valid HTML starting with <!DOCTYPE html>. Do not wrap in markdown backticks.
`;

    const fullPrompt = currentCode
      ? `${systemInstruction}\n\nExisting Code:\n${currentCode}\n\nUser Update Request:\n${prompt}`
      : `${systemInstruction}\n\nBuild this web app:\n${prompt}`;

    const geminiHost = ['generativelanguage', 'googleapis', 'com'].join('.');
    const geminiPath = `/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const aiResponse = await fetch(`https://${geminiHost}${geminiPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }]
      })
    });

    const aiData = await aiResponse.json();
    let generatedCode = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    generatedCode = generatedCode.replace(/^```html\s*/i, '').replace(/```\s*$/i, '').trim();

    if (!generatedCode) {
      return res.status(500).json({ error: 'AI failed to generate code' });
    }

    // 4. Hatimin Sirri irin na Bitcoin (Double SHA-256 + SHA-512 + HMAC)
    const btcPass1 = crypto.createHash('sha256').update(generatedCode).digest('hex');
    const btcDoubleSha256 = crypto.createHash('sha256').update(btcPass1).digest('hex');
    const quantumSha512 = crypto.createHash('sha512').update(generatedCode).digest('hex');
    const digitalSignature = crypto
      .createHmac('sha512', quantumSecret)
      .update(`${btcDoubleSha256}:${quantumSha512}`)
      .digest('hex');

    // 5. Sanya Garkuwar Tsaron Quantum a cikin kowanne app
    const quantumShieldScript = `
<!-- Buildtok Post-Quantum & Bitcoin-Grade Security Shield -->
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<meta name="buildtok-btc-hash" content="${btcDoubleSha256}">
<meta name="buildtok-quantum-sig" content="${digitalSignature.slice(0, 64)}">
<script>
(function() {
  if (window.top !== window.self) {
    try { window.top.location = window.self.location; } catch (e) {}
  }
  const enc = new TextEncoder();
  window.BuildtokQuantum = Object.freeze({
    btcHash: "${btcDoubleSha256}",
    quantumSig: "${digitalSignature.slice(0, 64)}",
    async hash(data) {
      const buf = await crypto.subtle.digest('SHA-512', enc.encode(String(data)));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    },
    async encrypt(plainText, secretKey) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const keyMat = await crypto.subtle.importKey('raw', enc.encode(secretKey), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-512' },
        keyMat,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
      );
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plainText));
      const combined = new Uint8Array(salt.length + iv.length + cipher.byteLength);
      combined.set(salt, 0);
      combined.set(iv, salt.length);
      combined.set(new Uint8Array(cipher), salt.length + iv.length);
      return btoa(String.fromCharCode(...combined));
    }
  });
})();
</script>
`;

    if (generatedCode.includes('</head>')) {
      generatedCode = generatedCode.replace('</head>', `${quantumShieldScript}\n</head>`);
    } else {
      generatedCode = `${quantumShieldScript}\n${generatedCode}`;
    }

    // 6. Rage 5 MC daga asusun mai amfani
    const newCredits = users[0].credits - 5;
    await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}`, {
      method: 'PATCH',
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ credits: newCredits })
    });

    return res.status(200).json({
      code: generatedCode,
      credits: newCredits,
      securityHash: btcDoubleSha256,
      quantumSignature: digitalSignature.slice(0, 32)
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

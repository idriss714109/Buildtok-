import crypto from 'crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { email, phrase, newPassword } = req.body;
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!email || !phrase || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Valid email, 12-word phrase, and 6+ char password required' });
    }

    const cleanPhrase = phrase.trim().toLowerCase().replace(/\s+/g, ' ');
    if (cleanPhrase.split(' ').length !== 12) {
      return res.status(400).json({ error: 'Recovery phrase must be exactly 12 words' });
    }

    const phraseHash = crypto
      .createHash('sha512')
      .update(`${email.toLowerCase()}:${cleanPhrase}`)
      .digest('hex');

    const profRes = await fetch(
      `${supabaseUrl}/rest/v1/profiles?email=eq.${encodeURIComponent(email.toLowerCase())}&select=id,phrase_hash`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`
        }
      }
    );
    const profiles = await profRes.json();

    if (!profiles || !profiles.length || !profiles[0].phrase_hash) {
      return res.status(403).json({ error: 'Invalid 12-Word Recovery Phrase! Access Denied.' });
    }

    const storedBuf = Buffer.from(profiles[0].phrase_hash, 'hex');
    const inputBuf = Buffer.from(phraseHash, 'hex');

    if (storedBuf.length !== inputBuf.length || !crypto.timingSafeEqual(storedBuf, inputBuf)) {
      return res.status(403).json({ error: 'Invalid 12-Word Recovery Phrase! Access Denied.' });
    }

    const userId = profiles[0].id;

    const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
      method: 'PUT',
      headers: {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password: newPassword })
    });

    if (!updateRes.ok) {
      return res.status(500).json({ error: 'Failed to reset password' });
    }

    return res.status(200).json({
      success: true,
      message: 'Account Recovered! Sign in with your new Password/PIN.'
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

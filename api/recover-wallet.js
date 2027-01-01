import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function hashQuantum(text) {
  const sha256_1 = crypto.createHash('sha256').update(text).digest('hex');
  const sha256_2 = crypto.createHash('sha256').update(sha256_1).digest('hex');
  return crypto.createHash('sha512').update(sha256_2).digest('hex');
}

function makeToken(payload) {
  const secret = process.env.JWT_SECRET || 'quantum-buildtok-secret-2027';
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 86400 * 30 })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(header + '.' + body).digest('base64url');
  return header + '.' + body + '.' + sig;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = req.body || {};
  const rawUser = String(body.username || body.surname || '').trim().replace(/^@+/, '').toLowerCase();
  const fullName = String(body.full_name || body.fullName || '@' + rawUser).trim();
  const seedPhrase = String(body.seed_phrase || body.seedPhrase || body.phrase || '').trim().toLowerCase().split(' ').filter(Boolean).join(' ');
  const passkey = String(body.passkey || '').trim();

  if (!rawUser || rawUser.length < 3) {
    return res.status(400).json({ error: 'Unique @username (3+ chars) is required.' });
  }
  if (seedPhrase.split(' ').length !== 12) {
    return res.status(400).json({ error: 'Valid 12-word seed phrase is required.' });
  }

  const phraseHash = hashQuantum(rawUser + ':' + seedPhrase + ':' + passkey);
  const syntheticEmail = [rawUser + '@livetok', 'name', 'ng'].join('.');
  const isOwner = rawUser === 'idriss';

  try {
    const { data: existing, error: fetchErr } = await supabase
      .from('profiles')
      .select('*')
      .or('username.ilike.' + rawUser + ',surname.ilike.' + rawUser)
      .maybeSingle();

    if (fetchErr) return res.status(500).json({ error: fetchErr.message });

    if (existing) {
      if (existing.phrase_hash && existing.phrase_hash !== phraseHash) {
        return res.status(403).json({ error: 'This @username is already claimed by another wallet, or your 12-word phrase/passkey is incorrect.' });
      }
      const updatedCredits = isOwner ? 999999 : (existing.credits ?? 55);
      await supabase
        .from('profiles')
        .update({ username: rawUser, credits: updatedCredits, phrase_hash: phraseHash })
        .eq('id', existing.id);

      const token = makeToken({ id: existing.id, username: rawUser, isOwner: isOwner });
      return res.status(200).json({
        token: token,
        profile: Object.assign({}, existing, { username: rawUser, credits: updatedCredits })
      });
    }

    const startCredits = isOwner ? 999999 : 55;
    const newId = crypto.randomUUID();
    const { data: created, error: insErr } = await supabase
      .from('profiles')
      .insert([{
        id: newId,
        username: rawUser,
        surname: rawUser,
        first_name: fullName,
        email: syntheticEmail,
        phrase_hash: phraseHash,
        credits: startCredits
      }])
      .select()
      .single();

    if (insErr) {
      return res.status(400).json({ error: 'Database error: ' + insErr.message });
    }

    const token = makeToken({ id: created.id, username: rawUser, isOwner: isOwner });
    return res.status(200).json({ token: token, profile: created });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

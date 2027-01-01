export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, paymentId, txid } = req.body || {};
  const piApiKey = process.env.PI_API_KEY;

  if (!piApiKey) {
    return res.status(500).json({ error: 'Missing PI_API_KEY' });
  }

  const piBase = ['https://api', 'minepi', 'com'].join('.');
  const endpoint =
    action === 'approve'
      ? piBase + '/v2/payments/' + paymentId + '/approve'
      : piBase + '/v2/payments/' + paymentId + '/complete';

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Key ' + piApiKey,
        'Content-Type': 'application/json',
      },
      body: action === 'complete' ? JSON.stringify({ txid }) : undefined,
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

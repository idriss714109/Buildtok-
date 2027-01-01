export default async function handler(req, res) {
  // Mayar da Paystack Public Key daga Vercel Environment Variables
  if (req.method === "GET") {
    return res.status(200).json({ paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || "" });
  }

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { action, paymentId, txid, reference } = req.body;

  try {
    if (action === "verify_paystack") {
      const verifyRes = await fetch(`https://paystack.co{reference}`, {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
      });
      const verifyData = await verifyRes.json();
      if (verifyData.status && verifyData.data.status === "success") {
        return res.status(200).json({ verified: true });
      }
      return res.status(400).json({ verified: false });
    }

    if (action === "approve") {
      const r = await fetch(`https://minepi.com{paymentId}/approve`, {
        method: "POST",
        headers: { Authorization: `Key ${process.env.PI_API_KEY}` }
      });
      return res.status(200).json(await r.json());
    }

    if (action === "complete") {
      const r = await fetch(`https://minepi.com{paymentId}/complete`, {
        method: "POST",
        headers: {
          Authorization: `Key ${process.env.PI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ txid })
      });
      return res.status(200).json(await r.json());
    }

    return res.status(400).json({ error: "Invalid action" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { action, paymentId, txid, reference } = req.body;

  try {
    // 1. Verify Paystack Web Payment (₦5 = 1 MC)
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

    // 2. Approve Pi Network Payment
    if (action === "approve") {
      const r = await fetch(`https://minepi.com{paymentId}/approve`, {
        method: "POST",
        headers: { Authorization: `Key ${process.env.PI_API_KEY}` }
      });
      return res.status(200).json(await r.json());
    }

    // 3. Complete Pi Network Payment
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

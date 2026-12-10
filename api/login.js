const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "sankalpa-admin";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { password } = req.body || {};
  if (password === ADMIN_PASSWORD) {
    return res.status(200).json({ ok: true, token: ADMIN_PASSWORD });
  }
  return res.status(401).json({ error: "Invalid password" });
}

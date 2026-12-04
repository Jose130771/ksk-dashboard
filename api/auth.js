const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'dev-secret-key';

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { user, pass } = req.body;

  // Usuarios permitidos: el de Iosif (DASH_USER/DASH_PASS) y uno aparte para el jefe
  // (DASH_USER2/DASH_PASS2). Para quitarle el acceso al jefe basta con borrar DASH_PASS2 en Vercel.
  const cuentas = [
    [process.env.DASH_USER, process.env.DASH_PASS],
    [process.env.DASH_USER2, process.env.DASH_PASS2],
  ].filter(([u, p]) => u && p);
  if (!user || !pass || !cuentas.some(([u, p]) => u === user && p === pass)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign({ user }, SECRET, { expiresIn: '8h' });

  return res.json({ token, expiresIn: 28800 });
};

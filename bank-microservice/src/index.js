const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { randomUUID } = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

//  Seguridad: Helmet añade headers HTTP seguros
app.use(helmet());

//  Rate limiting: protección contra abuso / DDoS
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100, // máximo 100 peticiones por ventana
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones. Intente más tarde." },
});
app.use(limiter);

app.use(express.json({ limit: "10kb" }));

//  Datos en memoria (simulación)
const accounts = new Map([
  ["ACC-001", { id: "ACC-001", holder: "Ana García",   balance: 15000.0, currency: "GTQ" }],
  ["ACC-002", { id: "ACC-002", holder: "Carlos López",  balance: 8500.50, currency: "GTQ" }],
  ["ACC-003", { id: "ACC-003", holder: "María Rodríguez", balance: 23000.0, currency: "GTQ" }],
]);

//  Health check (para Kubernetes)
app.get("/health", (_req, res) => {
  res.json({ status: "healthy", timestamp: new Date().toISOString() });
});

app.get("/ready", (_req, res) => {
  res.json({ status: "ready", timestamp: new Date().toISOString() });
});

//  Endpoints bancarios

// Listar todas las cuentas
app.get("/api/v1/accounts", (_req, res) => {
  const list = Array.from(accounts.values()).map(({ id, holder, currency }) => ({
    id,
    holder,
    currency,
  }));
  res.json({ data: list });
});

// Consultar saldo de una cuenta
app.get("/api/v1/accounts/:id/balance", (req, res) => {
  const account = accounts.get(req.params.id);
  if (!account) {
    return res.status(404).json({ error: "Cuenta no encontrada" });
  }
  res.json({
    id: account.id,
    holder: account.holder,
    balance: account.balance,
    currency: account.currency,
  });
});

// Transferencia entre cuentas
app.post("/api/v1/transfers", (req, res) => {
  const { from, to, amount } = req.body;

  if (!from || !to || !amount) {
    return res.status(400).json({ error: "Campos requeridos: from, to, amount" });
  }

  if (typeof amount !== "number" || amount <= 0) {
    return res.status(400).json({ error: "El monto debe ser un número positivo" });
  }

  const sender = accounts.get(from);
  const receiver = accounts.get(to);

  if (!sender) return res.status(404).json({ error: `Cuenta origen ${from} no encontrada` });
  if (!receiver) return res.status(404).json({ error: `Cuenta destino ${to} no encontrada` });
  if (sender.balance < amount) return res.status(422).json({ error: "Fondos insuficientes" });

  sender.balance = parseFloat((sender.balance - amount).toFixed(2));
  receiver.balance = parseFloat((receiver.balance + amount).toFixed(2));

  const transfer = {
    id: randomUUID(),
    from: sender.id,
    to: receiver.id,
    amount,
    currency: sender.currency,
    timestamp: new Date().toISOString(),
    status: "completed",
  };

  res.status(201).json({ data: transfer });
});

//  Manejo de rutas no encontradas
app.use((_req, res) => {
  res.status(404).json({ error: "Recurso no encontrado" });
});

//  Manejo global de errores (no exponer detalles)
app.use((err, _req, res, _next) => {
  console.error(`[ERROR] ${err.message}`);
  res.status(500).json({ error: "Error interno del servidor" });
});

//  Inicio del servidor
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Microservicio bancario corriendo en puerto ${PORT}`);
  console.log(`   Entorno: ${process.env.NODE_ENV || "development"}`);
});

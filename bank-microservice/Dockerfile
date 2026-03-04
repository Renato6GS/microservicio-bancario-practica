# ============================================================
#  DOCKERFILE SEGURO — Microservicio Bancario
#  Buenas prácticas aplicadas:
#   1. Build multi-stage (reduce tamaño y superficie de ataque)
#   2. Imagen base mínima (Alpine)
#   3. Usuario no-root
#   4. Sin secretos en la imagen
#   5. Healthcheck integrado
#   6. Dependencias solo de producción
#   7. Señales de proceso manejadas correctamente (dumb-init)
# ============================================================

# ── Etapa 1: Build ──────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /build

# Copiar solo archivos de dependencias primero (cache de capas)
COPY package.json package-lock.json* ./

# Instalar SOLO dependencias de producción
RUN npm ci --omit=dev --ignore-scripts && \
    npm cache clean --force

# ── Etapa 2: Producción ────────────────────────────────────
FROM node:20-alpine AS production

# Metadata de la imagen
LABEL maintainer="estudiante@universidad.edu" \
      description="Microservicio bancario seguro" \
      version="1.0.0"

# Instalar dumb-init para manejo correcto de señales PID 1
RUN apk add --no-cache dumb-init

# Crear usuario no-root (NUNCA correr como root en producción)
RUN addgroup -S bankapp && \
    adduser -S bankapp -G bankapp

# Directorio de trabajo con permisos correctos
WORKDIR /app
RUN chown bankapp:bankapp /app

# Copiar dependencias desde la etapa de build
COPY --from=builder --chown=bankapp:bankapp /build/node_modules ./node_modules

# Copiar código fuente
COPY --chown=bankapp:bankapp package.json ./
COPY --chown=bankapp:bankapp src/ ./src/

# Variables de entorno (no sensibles)
ENV NODE_ENV=production \
    PORT=3000

# Exponer puerto (documentación, no abre el puerto)
EXPOSE 3000

# Cambiar a usuario no-root
USER bankapp

# Healthcheck integrado en Docker
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Usar dumb-init como entrypoint para manejo de señales
ENTRYPOINT ["dumb-init", "--"]

# Comando de inicio
CMD ["node", "src/index.js"]

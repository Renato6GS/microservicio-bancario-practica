# Luis Renato Granados Ogaldez
# 2392-19-4642

# Microservicio Bancario Seguro en Kubernetes

> **Tarea:** Administración de Sitios Web  
> **Objetivo:** Construcción de una imagen Docker segura y desplegarlo en un clúster Kubernetes

---

## Estructura del proyecto

```
bank-microservice/
├── src/
│   └── index.js              # API REST del microservicio
├── k8s/
│   ├── 01-namespace.yaml     # Namespace aislado
│   ├── 02-configmap.yaml     # Config no sensible
│   ├── 03-secret.yaml        # Datos sensibles (base64)
│   ├── 04-deployment.yaml    # Despliegue con seguridad
│   └── 05-service.yaml       # Exposición del servicio
├── Dockerfile                 # Imagen segura multi-stage
├── .dockerignore              # Archivos excluidos del build
├── package.json               # Dependencias Node.js
└── README.md                  # Este archivo
```

---

## Parte 1: Imagen Docker segura

### Prácticas de seguridad aplicadas

| Práctica | Descripción |
|---|---|
| **Multi-stage build** | Separa compilación de runtime, reduce tamaño |
| **Imagen base Alpine** | Superficie de ataque mínima (~50MB vs ~900MB) |
| **Usuario no-root** | El contenedor corre como `bankapp` (UID 1000) |
| **dumb-init** | Manejo correcto de señales (PID 1 problem) |
| **Solo deps de producción** | `npm ci --omit=dev` elimina devDependencies |
| **Healthcheck** | Docker monitorea la salud del contenedor |
| **Body limit** | Express limita el payload a 10KB |
| **Helmet** | Headers HTTP de seguridad automáticos |
| **Rate limiting** | Máximo 100 req/15min por IP |

### Construir la imagen

```bash
cd bank-microservice

# Construir
docker build -t bank-microservice:1.0.0 .

# Verificar tamaño (debería ser ~80-90MB, no 900MB+)
docker images bank-microservice

# Probar localmente
docker run -d -p 3000:3000 --name bank-test bank-microservice:1.0.0

# Verificar que funciona
curl http://localhost:3000/health
curl http://localhost:3000/api/v1/accounts

# Detener contenedor de prueba
docker stop bank-test && docker rm bank-test
```

### Escanear vulnerabilidades con Trivy

```bash
# Instalar Trivy
sudo apt-get install -y wget apt-transport-https gnupg lsb-release
wget -qO - https://aquasecurity.github.io/trivy-repo/deb/public.key | sudo apt-key add -
echo "deb https://aquasecurity.github.io/trivy-repo/deb $(lsb_release -sc) main" | sudo tee /etc/apt/sources.list.d/trivy.list
sudo apt-get update && sudo apt-get install -y trivy

# Escanear la imagen
trivy image bank-microservice:1.0.0

# Escanear solo vulnerabilidades HIGH y CRITICAL
trivy image --severity HIGH,CRITICAL bank-microservice:1.0.0
```

### Verificar que NO corre como root

```bash
docker run --rm bank-microservice:1.0.0 whoami
# Debe mostrar: bankapp
```

---

## Parte 2: Despliegue en Kubernetes (Minikube)

### Instalar Minikube

```bash
# Descargar Minikube
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube
rm minikube-linux-amd64

# Instalar kubectl
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install kubectl /usr/local/bin/kubectl
rm kubectl
```

### Iniciar el clúster

```bash
# Crear clúster con Docker como driver (para la práctica se utilizó WSL2)
minikube start --driver=docker

# Verificar que está corriendo
minikube status
kubectl cluster-info
```

### Cargar la imagen en Minikube

```bash
# IMPORTANTE: Minikube tiene su propio registry interno.
# Cargar la imagen local al clúster:
minikube image load bank-microservice:1.0.0

# Verificar que la imagen está dentro de Minikube
minikube image list | grep bank
```

### Desplegar los manifiestos

```bash
# Aplicar todos los manifiestos en orden
kubectl apply -f k8s/01-namespace.yaml
kubectl apply -f k8s/02-configmap.yaml
kubectl apply -f k8s/03-secret.yaml
kubectl apply -f k8s/04-deployment.yaml
kubectl apply -f k8s/05-service.yaml
```

### Verificar el despliegue

```bash
# Ver todos los recursos en el namespace
kubectl get all -n bank-system

# Ver pods corriendo
kubectl get pods -n bank-system

# Ver logs de un pod
kubectl logs -f -l app=bank-microservice -n bank-system

# Ver detalles del deployment
kubectl describe deployment bank-microservice -n bank-system
```

### Acceder al microservicio

```bash
# Opción 1: Con minikube service (abre automáticamente)
minikube service bank-microservice -n bank-system

# Opción 2: Port-forward manual
kubectl port-forward service/bank-microservice 8080:80 -n bank-system
# Luego acceder en: http://localhost:8080

# Probar los endpoints
curl http://localhost:8080/health
curl http://localhost:8080/api/v1/accounts
curl http://localhost:8080/api/v1/accounts/ACC-001/balance

# Probar una transferencia
curl -X POST http://localhost:8080/api/v1/transfers \
  -H "Content-Type: application/json" \
  -d '{"from": "ACC-001", "to": "ACC-002", "amount": 500}'
```

---

## Comandos útiles para el ejercicio

```bash
# Ver eventos del namespace
kubectl get events -n bank-system --sort-by=.metadata.creationTimestamp

# Escalar réplicas
kubectl scale deployment bank-microservice -n bank-system --replicas=3

# Entrar a un pod para debugging
kubectl exec -it <nombre-del-pod> -n bank-system -- /bin/sh

# Eliminar todo
kubectl delete -f k8s/

# Detener Minikube
minikube stop

# Eliminar clúster completamente
minikube delete
```

---

## Resumen de seguridad del Deployment (k8s)

| Medida | Archivo | Descripción |
|---|---|---|
| `runAsNonRoot: true` | deployment | Prohibe ejecución como root |
| `readOnlyRootFilesystem` | deployment | Filesystem inmutable |
| `drop: ALL` capabilities | deployment | Sin capacidades privilegiadas de Linux |
| `allowPrivilegeEscalation: false` | deployment | Impide escalar privilegios |
| `automountServiceAccountToken: false` | deployment | No expone token del service account |
| Límites de CPU/Memoria | deployment | Evita monopolización de recursos |
| Liveness y Readiness probes | deployment | Kubernetes detecta y reinicia pods enfermos |
| Secrets en base64 | secret | Datos sensibles separados del código |
| Namespace dedicado | namespace | Aislamiento lógico de recursos |

# OPERACIÓN LUMIÈRE — Recupera la luz

Aplicación web para una gimcana tecnológica educativa. Los equipos recorren la escuela, escanean códigos QR, superan siete pruebas sobre Producción Creativa con IA y recuperan, letra a letra, la palabra **LUMIÈRE** para "devolver la luz" al aula.

| Móvil: panel del equipo | Móvil: misión | Final | Profesor |
|---|---|---|---|
| ![Inicio](docs/capturas/movil-inicio.png) | ![Misión](docs/capturas/movil-mision.png) | ![Luz recuperada](docs/capturas/movil-luz.png) | ![Panel](docs/capturas/admin-resumen.png) |

---

## Índice

1. [Qué incluye](#1-qué-incluye)
2. [Arquitectura](#2-arquitectura)
3. [Puesta en marcha en tu ordenador](#3-puesta-en-marcha-en-tu-ordenador)
4. [Configurar el administrador](#4-configurar-el-administrador)
5. [Base de datos y almacenamiento](#5-base-de-datos-y-almacenamiento)
6. [Desplegar en Internet con HTTPS](#6-desplegar-en-internet-con-https)
7. [Generar e imprimir los QR](#7-generar-e-imprimir-los-qr)
8. [Incorporar los audios de ElevenLabs](#8-incorporar-los-audios-de-elevenlabs)
9. [Guion para el día de la actividad](#9-guion-para-el-día-de-la-actividad)
10. [Funcionamiento detallado](#10-funcionamiento-detallado)
11. [Seguridad](#11-seguridad)
12. [Pruebas automáticas](#12-pruebas-automáticas)
13. [Limitaciones conocidas](#13-limitaciones-conocidas)

---

## 1. Qué incluye

- **Pantalla principal (móvil):** contador grande HH:MM:SS, palabra final con las letras recuperadas (`L _ M _ È _ E`), campo de palabra final bloqueado hasta aprobar las 7 pruebas y botón **ESCANEAR NUEVA MISIÓN**.
- **Escáner QR** desde el navegador (html5-qrcode y el detector nativo del navegador cuando existe), con **código manual** si la cámara falla y mensajes claros si se deniega el permiso.
- **7 misiones** con narrativa, instrucciones, prueba interactiva (fragmentos de prompt, propuestas de diseño, listas ordenables, tablas de base de datos, tienda online ficticia y mensaje cifrado), campos de respuesta y entrega de fotos o documentos.
- **Reproductor de audio** por misión, preparado para los archivos de ElevenLabs. Si falta un audio, muestra «Audio pendiente de incorporación» y no usa voces provisionales.
- **Panel de ADMINISTRADOR** con contraseña: resumen, control del contador (iniciar, pausar, reanudar, añadir tiempo, finalizar y reiniciar), revisión con aprobación o rechazo comentado, solucionario de cada prueba, gestión de equipos y códigos, desbloqueo manual de emergencia, subida de audios y descarga del PDF de QR.
- **Modo proyector** (`/proyector`): contador gigante y letras de cada equipo para el aula a oscuras.
- **Desbloqueo final:** las letras se iluminan, se valida «LUMIÈRE» con su acento y se pasa a una pantalla luminosa con la señal **«ENCENDED LAS LUCES DEL AULA»**. El profesor recibe el mismo aviso en su panel.
- **PDF A4** con portada y una página por misión con QR reales. Hay dos versiones: la oscura y otra de ahorro de tinta.

![PDF de QR](docs/capturas/pdf-qr.png)

## 2. Arquitectura

```
Móviles de los alumnos ─┐                       ┌─ SQLite (lumiere.db)
Portátil del profesor  ─┼─ HTTPS ─▶ Node.js ────┼─ uploads/   (entregas)
Proyector del aula     ─┘           Express     └─ audio/     (audios subidos)
                                     + React (SPA compilada)
```

| Capa | Tecnología | Motivo |
|---|---|---|
| Frontend | React 19, TypeScript, Vite y React Router | SPA rápida y responsive; el escáner y el panel se cargan bajo demanda (~93 KB gzip en la carga inicial del móvil) |
| Backend | Node.js 22 y Express 5 | API REST, sesiones, validación y generación del PDF |
| Base de datos | SQLite (better-sqlite3, modo WAL) | Compartida por todos los dispositivos a través del servidor y transaccional. No necesita ningún servicio externo |
| Archivos | Disco del servidor (`DATA_DIR`) | Entregas con nombres aleatorios que solo descargan el equipo propietario y el profesor |
| QR / PDF | `qrcode` y `pdfkit` (tipografías Orbitron y Exo 2 incrustadas) | QR generados en el servidor con el identificador real |
| Escáner | `html5-qrcode` y `BarcodeDetector` nativo | Funciona en Safari (iPhone) y Chrome (Android) |

**¿Por qué no Supabase?** El enunciado lo proponía como opción. He elegido un servidor propio con SQLite por tres razones:

1. **Todo se puede verificar de extremo a extremo.** Las pruebas automáticas arrancan el servidor real y recorren el flujo completo (ver §12).
2. **No dependes de cuentas, claves ni límites de un tercero.** Un único servicio y una única variable secreta (la contraseña).
3. **Las reglas de negocio quedan centralizadas y protegidas en el servidor:** quién puede aprobar, que la misión 7 exija las 6 anteriores, que la palabra final no se acepte antes de tiempo, etc. Con Supabase habría que replicarlas en políticas RLS y funciones.

Para dos equipos y un profesor, una sola instancia con SQLite es más que suficiente.

### Estructura

```
client/            Frontend React
  src/pages/       Pantallas de equipo (acceso, panel, misión)
  src/admin/       Panel de administrador y proyector
  src/components/  Contador, escáner, audio, pruebas, animación final…
server/            Backend Express
  content/missions.ts   ← textos de las 7 misiones y solucionario (editable)
  game.ts          Reglas del juego (estados, entregas, aprobación, palabra final)
  timer.ts         Contador persistente
  pdf.ts           PDF de QR
shared/types.ts    Tipos comunes
audio/             Audios definitivos (mision-1.mp3 … mision-7.mp3)
tests/             Pruebas de API y de navegador
deploy/            docker-compose + Caddy para servidor propio
```

## 3. Puesta en marcha en tu ordenador

Requisitos: **Node.js 20.12 o superior** (recomendado 22).

```bash
npm install
```

```bash
cp .env.example .env
```

Edita `.env` y pon una `ADMIN_PASSWORD` de al menos 10 caracteres. Después:

```bash
npm run dev
```

- App de equipos: <http://localhost:5173>
- Panel del profesor: <http://localhost:5173/admin>

Modo producción en local:

```bash
npm run build
```

```bash
npm start
```

Este modo sirve en <http://localhost:3000>.

> En `localhost` la cámara funciona sin HTTPS. Para probar con **móviles reales** necesitas HTTPS (ver §6). Para una prueba rápida puedes crear un túnel temporal con `npx cloudflared tunnel --url http://localhost:3000` y abrir en el móvil la dirección `https://…trycloudflare.com` que te dé.

## 4. Configurar el administrador

El administrador es solo el profesor y se identifica con una contraseña que **nunca está en el código fuente**. Se define en el servidor con una de estas dos variables de entorno:

| Variable | Uso |
|---|---|
| `ADMIN_PASSWORD` | La contraseña tal cual (mínimo 10 caracteres). Es lo más sencillo en plataformas como Render o Railway, que guardan las variables cifradas. |
| `ADMIN_PASSWORD_HASH` | Un hash scrypt, para no guardar la contraseña en claro. Se genera con el comando de abajo y se copia la línea que imprime. |

```bash
npm run hash-password -- "una contraseña larga y difícil"
```

- Si ninguna está definida, o la contraseña es corta, **el acceso de administrador queda desactivado** y la pantalla de acceso lo indica.
- Para cambiar la contraseña, modifica la variable y reinicia el servicio.
- La sesión del profesor dura 12 h. «Salir» la cierra al momento.
- Tras 8 intentos fallidos en 15 minutos, el acceso se bloquea temporalmente.

## 5. Base de datos y almacenamiento

**No hay que conectar ninguna base de datos externa.** Al arrancar, el servidor crea y prepara automáticamente en `DATA_DIR`:

```
DATA_DIR/
  lumiere.db      Base de datos SQLite (equipos, misiones, entregas, contador, sesiones)
  uploads/        Fotos y documentos entregados
  audio/          Audios subidos desde el panel
```

En el primer arranque también genera los **identificadores secretos de los 7 QR** y **dos equipos** («Equipo Aurora» y «Equipo Nébula»), con un código de acceso cada uno. Puedes renombrarlos desde el panel.

Lo único importante: **`DATA_DIR` tiene que estar en un disco persistente.** Si se borra, se pierden las entregas y se generan QR nuevos, y habría que reimprimirlos. En los despliegues de §6 ya está configurado.

**Copia de seguridad:** basta con copiar la carpeta `DATA_DIR`. Para una copia en caliente del archivo de base de datos:

```bash
sqlite3 data/lumiere.db ".backup copia.db"
```

## 6. Desplegar en Internet con HTTPS

La cámara del móvil **solo funciona con HTTPS**. Las tres opciones siguientes dan HTTPS automático. En producción la app redirige http→https y activa HSTS y cookies `Secure`.

### Opción A — Render (la más sencilla)

1. Sube este repositorio a GitHub (ya lo está).
2. En <https://render.com> → **New → Blueprint** y elige el repositorio. Render leerá `render.yaml`.
3. Cuando te lo pida, rellena `ADMIN_PASSWORD`. `PUBLIC_URL` puede quedar vacía al principio.
4. Al terminar tendrás una dirección `https://operacion-lumiere.onrender.com`. Si quieres, ponla en `PUBLIC_URL` y vuelve a desplegar.

> El blueprint usa el plan *Starter* porque el plan gratuito **no tiene disco persistente** y perderías los datos en cada reinicio.

### Opción B — Railway

1. <https://railway.app> → **New Project → Deploy from GitHub repo**. Railway detecta el `Dockerfile`.
2. En el servicio: **Settings → Volumes → Add Volume** con *mount path* `/data`.
3. **Variables:** `ADMIN_PASSWORD=…` (y, opcionalmente, `PUBLIC_URL`).
4. **Settings → Networking → Generate Domain** para obtener la URL `https://…up.railway.app`.

### Opción C — Servidor propio o VPS con dominio (Docker + Caddy)

```bash
cp .env.example .env
```

Edita `.env` (contraseña y `PUBLIC_URL=https://tu-dominio`) y cambia el dominio en `deploy/Caddyfile`. Después:

```bash
docker compose -f deploy/docker-compose.yml up -d --build
```

Caddy obtiene y renueva el certificado HTTPS automáticamente. El dominio debe apuntar a la IP del servidor y los puertos 80 y 443 deben estar abiertos.

### Variables de entorno

| Variable | Por defecto | Descripción |
|---|---|---|
| `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` | — | Contraseña del profesor (§4) |
| `PUBLIC_URL` | URL de la petición | Dirección pública que va dentro de los QR |
| `DATA_DIR` | `./data` (`/data` en Docker) | Base de datos y archivos |
| `PORT` | `3000` | Puerto HTTP interno |
| `DEFAULT_DURATION_MIN` | `90` | Duración inicial del contador |
| `MAX_UPLOAD_MB` | `15` | Tamaño máximo por archivo entregado |
| `MAX_AUDIO_MB` | `40` | Tamaño máximo por audio |
| `TRUST_PROXY` | `1` | Saltos de proxy de confianza (para detectar HTTPS e IP) |

## 7. Generar e imprimir los QR

1. Entra en `https://tu-app/admin` → pestaña **QR y audios**.
2. Pulsa **Descargar PDF**. Hay una versión con diseño oscuro y otra de ahorro de tinta.
3. Imprime en A4 al 100 % (sin «ajustar a página») y esconde cada página en su zona recomendada.

Importante:

- **Descarga el PDF desde la dirección pública definitiva** (o define `PUBLIC_URL`). Los QR contienen esa dirección, y el panel avisa si estás en `localhost` o sin HTTPS.
- Cada QR contiene `https://tu-app/m/LMR…`, con un identificador aleatorio de 59 bits. No se puede adivinar ni deducir del número de misión. Si un alumno lo escanea con la cámara normal del móvil, se abre la app y la misión se desbloquea en cuanto inicia sesión con su equipo.
- Debajo de cada QR va impreso el **código manual** (`LMR-XXXX-XXXX-XXXX`) por si la cámara falla.
- **Reiniciar la actividad no cambia los QR**, así que puedes reutilizar las copias impresas en otras sesiones.
- Si se pierde o se estropea un QR durante la actividad: pestaña **Equipos → Desbloquear** en esa misión.

## 8. Incorporar los audios de ElevenLabs

Hay dos formas. Las dos funcionan sin tocar el código.

**A. Desde el panel (recomendada):** pestaña **QR y audios → Subir audio** junto a cada misión. Admite MP3, M4A, WAV y OGG. Se guarda en `DATA_DIR/audio/` y sustituye al anterior.

**B. En el repositorio:** copia los archivos a la carpeta `audio/` con estos nombres exactos y vuelve a desplegar:

```
audio/mision-1.mp3   Laboratorio de Inteligencia Artificial
audio/mision-2.mp3   Universo del Diseño
audio/mision-3.mp3   Máquina de Aplicaciones
audio/mision-4.mp3   Información Clasificada
audio/mision-5.mp3   Estrategia de Posicionamiento
audio/mision-6.mp3   Rescate del E-commerce
audio/mision-7.mp3   El Expediente Final
```

Si hay un audio en los dos sitios, tiene prioridad el subido desde el panel. Hasta que exista el archivo, los alumnos ven «Audio pendiente de incorporación». El reproductor permite reproducir, pausar, avanzar y volver a escuchar, y el profesor puede escuchar cada audio desde la pestaña de revisión.

> Exporta desde ElevenLabs en MP3 de 128 kbps. Una locución de 1–2 minutos ocupa entre 1 y 2 MB y carga rápido en el móvil.

## 9. Guion para el día de la actividad

**Antes**

1. Despliega la app (§6) y comprueba que entras en `/admin`.
2. En **Equipos**, pon los nombres y apunta los dos **códigos de acceso**.
3. Sube los audios (§8), descarga e imprime el PDF (§7) y esconde los QR.
4. Prueba un QR con tu móvil. Después, **Resumen → Reiniciar actividad** para dejarlo todo a cero.
5. Fija la duración (p. ej. 90 min) en **Resumen → Guardar duración**.

**Durante**

1. Da a cada equipo su código. Pueden entrar desde varios móviles a la vez.
2. Abre `/proyector` en el ordenador del aula y pulsa **▶ INICIAR MISIÓN**.
3. Revisa las entregas en **Revisión de pruebas**. La pestaña muestra cuántas hay pendientes y cada misión incluye su solucionario.
4. Si se agota el tiempo, los alumnos ven «MISIÓN FALLIDA» y tú decides si concedes **+5 / +10 / +15 min**.
5. Cuando un equipo escribe LUMIÈRE, su móvil, el proyector y tu panel muestran la señal: **enciende las luces**.

## 10. Funcionamiento detallado

### Estados de cada misión (por equipo)

| Estado | Cuándo |
|---|---|
| Bloqueada | Todavía no se ha escaneado su QR |
| Disponible | QR escaneado (persiste aunque se cierre el navegador) |
| En curso | El equipo ha abierto la misión |
| Entregada | Recepción de la entrega (aviso «Entregada ✓» en el móvil; cuenta en «Pruebas entregadas») |
| Pendiente de revisión | Entrega guardada y bloqueada a la espera del profesor |
| Aprobada | El profesor la aprueba y la letra se desbloquea |
| Rechazada | El profesor indica el motivo y el equipo puede volver a entregar (el formulario se precarga con su respuesta anterior) |

La misión 7 solo muestra el mensaje cifrado y admite entregas cuando las misiones 1 a 6 están aprobadas.

### Contador

El servidor guarda el instante de inicio, las pausas acumuladas y el tiempo extra, y calcula el tiempo restante en cada petición. Por eso **no se reinicia** al recargar, al cerrar el navegador ni al reiniciar el servidor, y no depende de la hora del móvil. Mientras está en espera, en pausa o agotado no se puede escanear ni entregar. Cuando todos los equipos resuelven la palabra final, se detiene solo.

### Palabra final

No distingue mayúsculas de minúsculas, pero **exige el acento grave**: `lumière` y `LUMIÈRE` son válidas, y `LUMIERE` o `LUMIÉRE` no lo son. Si solo falla el acento, el sistema da una pista. Hay botones È/É/Ê/À para teclados que no los tienen a mano.

### Editar las pruebas

Todos los textos están en `server/content/missions.ts`: narrativa, instrucciones, tablas, campos, recompensa, zona y solucionario. Las propuestas de diseño (misión 2) y la tienda ficticia (misión 6) están en `client/src/components/ChallengeBlocks.tsx`.

## 11. Seguridad

- **Administrador:** contraseña solo en variables de entorno, sin contraseña fija en el código. Se compara en tiempo constante o con scrypt y hay límite de intentos. La sesión usa una cookie `HttpOnly`, `Secure` y `SameSite=Strict`, y en la base de datos solo se guarda el hash del token.
- **Todas las operaciones de administración** (aprobar, rechazar, contador, equipos, PDF, audios) se comprueban en el servidor. Ocultar botones no se considera protección.
- **Equipos:** cada uno entra con su código. Un equipo no puede ver ni descargar las entregas del otro (respuesta 403). Regenerar un código cierra las sesiones abiertas de ese equipo.
- **QR:** identificadores aleatorios que no contienen contraseñas. Desbloquear con un número o un código inventado falla, y los intentos están limitados por equipo.
- **Archivos:** se valida el contenido real (firma binaria) y no la extensión. Límite de 15 MB y 3 archivos. Se guardan con nombre aleatorio fuera de la carpeta pública y se sirven con `nosniff` y una CSP restrictiva.
- **CSRF:** las peticiones que modifican datos exigen una cabecera propia. **Cabeceras:** Helmet (CSP, HSTS en producción).
- **El contenido de una misión solo se envía cuando está desbloqueada**, y el solucionario nunca llega a los alumnos.
- `localStorage` solo guarda borradores de respuestas por comodidad. La fuente de verdad es siempre el servidor.

## 12. Pruebas automáticas

```bash
npm run build
```

```bash
npm test
```

`npm test` lanza 18 pruebas de API contra el servidor real. Cubren autenticación, CSRF, que los 7 QR se lean y sean únicos (también **rasterizando el PDF y decodificando cada QR impreso**), el desbloqueo solo con el QR correcto, la validación de archivos, que las entregas lleguen al profesor, la privacidad entre equipos, el rechazo y la reentrega, que cada aprobación desbloquee la letra correcta, la persistencia del contador (pausa y **reinicio del servidor**), el tiempo agotado y el tiempo extra, el bloqueo de la palabra final, la regla de la misión 7, el acento de LUMIÈRE y el reinicio.

```bash
npm run test:e2e
```

`npm run test:e2e` hace la prueba de navegador con Playwright. Emula un **iPhone 13** y un **Pixel 7**, con una **cámara simulada que muestra el QR generado por la app**. Comprueba escaneo, cámara denegada, código manual, entrega con foto, revisión del profesor, recarga del contador, animación final y que ninguna pantalla desborde en horizontal. Las capturas se guardan en `test-results/`. Necesita `ffmpeg` y Playwright con Chromium.

## 13. Limitaciones conocidas

- **Las luces del aula no se controlan físicamente** (haría falta hardware). La app da una señal visual al profesor.
- Hay que ejecutar **una sola instancia** del servidor (SQLite en disco local). Es lo previsto para esta actividad.
- El panel muestra las imágenes HEIC (formato de algunos iPhone) como descarga, porque no todos los navegadores las previsualizan. Safari suele convertirlas a JPG automáticamente al subirlas.
- Las propuestas de diseño de la misión 2 usan fuentes del sistema a propósito (cursiva, tipo cómic…). Su aspecto exacto varía un poco entre dispositivos, pero los errores que hay que detectar se mantienen.

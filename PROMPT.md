# Prompt Refinado — Adamo Fiber Quest (Edición Familiar KEYCOM-90)

Actúa como un desarrollador senior de videojuegos web especializado en estética retro 16-bit (años 90), gráficos vectoriales/pixel-art procedurales y diseño UX accesible para todos los públicos (niños de 5 a 12 años, adolescentes y adultos en familia).

Tu objetivo es programar **Adamo Fiber Quest**, un videojuego web educativo, táctil y muy divertido para el "Día de las Familias" de **Adamo Telecom**. El juego combina la mecánica clásica de *Pipe Mania* (1989) con el uso de **KeyCom (de Keypro)**, el sistema GIS que utiliza Adamo para diseñar y mantener su red de fibra óptica, recorriendo la historia y operativa de la empresa desde 2007 hasta la fibra de 10.000 Mb.

---

### 1. Arquitectura técnica y despliegue (GitHub Pages)
- **Stack:** HTML5, CSS3 y JavaScript Vanilla (ES6+). **Cero frameworks, cero librerías externas (salvo Google Fonts con fallback seguro) y cero pasos de compilación.**
- **Estructura de archivos del juego:** Exactamente 3 archivos limpios y listos para servir en GitHub Pages:
  1. `index.html`
  2. `style.css`
  3. `game.js`
- **Cero activos externos:** No uses URLs de imágenes ni archivos `.mp3`. Dibuja todos los sprites (Central OLT, caja CTO, casas, escuela, ayuntamiento, árboles, río, montaña, roca/tubería subterránea, topo, conducto inundado, cables de fibra, avatares y el personaje guía KeyBot) mediante **SVG inline o Canvas con estética pixel-art**.
- **Responsive y táctil (móvil, tablet y PC):**
  - Debe encajar sin scroll incómodo en móvil vertical (`375x667`), tablet y portátil (`1280x720`) usando `100dvh` y layout adaptativo (barra de capas horizontal arriba en móvil; panel lateral derecho en escritorio).
  - Áreas táctiles generosas (mínimo 44x44 px), `touch-action: manipulation`, sin selección accidental de texto ni zoom por doble toque.
- **Sin dependencias de red en partida:** Todo funciona de forma instantánea incluso en un Wi-Fi saturado.

---

### 2. Estética (Consola GIS de los años 90 + Adamo)
- **Marco visual:** Consola retro portátil/estación GIS de los años 90 llamada **"KEYCOM-90"** con carcasa gris oscuro (`#2B2D42`), biseles estilo 16-bit, LED verde parpadeante (`ONLINE`) y bordes pixelados.
- **Paleta de colores:**
  - Rojo Adamo: `#E30613` (botones principales, detalles de la central y marca).
  - Fibra iluminada (señal activa): `#00F5FF` (cian neón brillante) con pulso luminoso animado.
  - Fibra sin señal: `#6C757D` (gris metálico).
  - Mapa base: verdes vibrantes estilo SNES (`#4CAF50` / `#388E3C`), agua azul (`#2196F3`), tejados cálidos.
  - Modo Subsuelo (Rayos X GIS): superposición oscura semitransparente con rejilla verde fósforo / ámbar (`#FFD166`) que revela bloqueos y averías bajo tierra.
- **Tipografía:** `'Press Start 2P'` de Google Fonts para títulos, botones y marcadores (fallback `'Courier New', monospace`) y sans-serif limpia (`system-ui`, negrita) para diálogos cortos de KeyBot, garantizando lectura fácil para peques de 5–6 años.

---

### 3. Mecánica principal: Fibra Óptica + Capas GIS de KeyCom

#### A. Cuadrícula y motor de conexiones (CRÍTICO)
Implementa un motor basado en puertos cardinales `[Norte=1, Este=2, Sur=4, Oeste=8]` para cada casilla:
- **Casillas fijas (nunca rotan):**
  - `olt`: Central de Adamo (origen de la señal).
  - `cto`: Caja de distribución de fibra (nodo repartidor obligatorio).
  - `house`: Destino (casa, escuela rural o ayuntamiento; se ilumina con icono Wi-Fi animado al recibir señal).
  - `obstacle_surface`: Árboles, río o montaña (visibles en Capa Mapa).
- **Casillas de cable rotables (giran 90° al clic/toque):**
  - `straight` (recto), `curve` (codo), `tee` (bifurcación en T) y `cross` (cruce).
- **Mecánica subterránea (visible/interactiva en Capa `🔍 SUBSUELO`):**
  - `blocked_rock`: En superficie parece un tramo de cable atajo normal, pero bajo tierra hay una **roca gigante o tubería de agua** que bloquea el paso de la luz. Al activar `SUBSUELO` se ve el bloqueo en rayos X, obligando a desviar la señal por una ruta alternativa.
  - `fault_mole`: Cable mordido por un **topo travieso** bajo tierra. Invisible en vista normal; al activar `SUBSUELO`, el jugador toca al topo para ahuyentarlo y empalmar la fibra (efecto chispas + sonido *zap*), convirtiéndolo en un cable normal rotable.
  - `fault_water`: **Conducto inundado** bajo tierra (niveles avanzados). Al activar `SUBSUELO`, el jugador lo toca para bombear el agua y habilitar el paso de la señal.
- **Garantía matemática de solución:** Cada nivel se define desde su **matriz resuelta**, verificada por el mismo algoritmo BFS del juego desde `olt` hasta todas las `cto` y `house`. Al iniciar el nivel, se desordenan las rotaciones aleatoriamente (`1`, `2` o `3` giros) asegurando que nunca empiece resuelto.

#### B. Panel de Capas GIS de KeyCom
Panel titulado **"CAPAS KEYCOM"** con 3 interruptores retro interactivos en tiempo real:
1. **`🗺️ MAPA`** (activa por defecto): Terreno, árboles, casas, ríos y montañas. Al desactivarla, muestra el plano técnico limpio en modo esquema GIS.
2. **`🔍 SUBSUELO`** (desactivada por defecto): Vista Rayos X del GIS. Revela rocas/tuberías bloqueantes y averías (`fault_mole`, `fault_water`) para repararlas al tocarlas.
3. **`⚡ RED FIBRA`** (activa por defecto): Ilumina en tiempo real los cables que reciben luz desde la OLT (calculado por BFS en cada giro).

#### C. Fluidez, feedback y ayudas para todos los públicos
- **Botón principal `"¡ENVIAR LUZ!"`:**
  - Mientras juegas, la luz avanza en tiempo real si `RED FIBRA` está activa.
  - Cuando conectas todas las CTO y casas, el botón **brilla y late** invitando a lanzar el pulso final de celebración.
  - Si lo pulsas antes de completar el circuito, lanza un paquete de luz hasta el punto de corte, salta una chispa simpática y KeyBot da una pista contextual (p. ej. recomendando activar `SUBSUELO` si chocaste con una roca o topo oculto).
- **Estrellas opcionales (1 a 3 ★) sin temporizador punitivo:** Nunca hay "Game Over" por tiempo; los peques disfrutan sin presión y los mayores/padres pueden intentar conseguir las 3 estrellas optimizando el número de giros.
- **Botón `"💡 PISTA"`:** Resalta en dorado la siguiente pieza a girar o señala el botón `🔍 SUBSUELO` si queda una avería oculta sin reparar.
- **Botón `"🔄 REINICIAR"`:** Reinicia el nivel actual.

---

### 4. Progresión: Campaña de 6 niveles + Modo Infinito
Cada nivel arranca con un modal retro muy corto de **KeyBot** (máximo 2 frases alegres):
1. **Nivel 1 (5x5) — "2007: ¡Nace la Fibra!"**: OLT → 1 casa. Tutorial natural de rotación.
2. **Nivel 2 (5x5) — "¡Conectando el Barrio!"**: OLT → CTO → 2 casas con bifurcación en T rodeando un parque.
3. **Nivel 3 (6x6) — "¡Fibra para los Pueblos!"**: Ríos, montañas y un atajo bloqueado bajo tierra (`blocked_rock`) que enseña a usar `SUBSUELO` para esquivar rocas.
4. **Nivel 4 (6x6) — "¡Alerta en KeyCom! El Topo Travieso"**: 2 topos mordiendo cables (`fault_mole`) + 1 atajo con roca, conectando 2 casas y 1 escuela rural.
5. **Nivel 5 (6x6) — "¡Tormenta en el Valle!"**: Introduce conductos inundados (`fault_water`) junto a topos y rocas, conectando 3 edificios rurales.
6. **Nivel 6 (7x7) — "¡Misión Final: Fibra 10.000 Mb!"**: Gran reto familiar con 2 CTO, 4 destinos, topos, agua y rocas subterráneas.
7. **Modo Infinito (desbloqueable al terminar la campaña):** Generador procedural de tableros 6x6/7x7 garantizados por árbol generador + BFS, con contador de racha y récord guardado en `localStorage`.

---

### 5. Recompensa final: Carnet Oficial GIS (Descargable y Compartible)
Al completar la campaña (y accesible después desde el menú):
- Lluvia de confeti pixelado y fanfarria 8-bit.
- **"CARNET OFICIAL DE EXPERTO/A GIS DE ADAMO"** con:
  - Selector de avatar pixel-art (**KeyBot**, **Técnica**, **Técnico**, **Topo Amigo**).
  - Campo de nombre en vivo.
  - Estrellas totales conseguidas, rango dinámico según estrellas y velocidad (`10.000 Mb/s`).
  - Botón **"📸 GUARDAR CARNET"** (renderiza en `<canvas>` y descarga PNG).
  - Botón **"📤 COMPARTIR"** (Web Share API en móvil para enviar por WhatsApp en un toque, con fallback a descarga PNG).

---

### 6. Audio procedural 8-bit (Web Audio API)
Módulo de sonido integrado en `game.js` con botón `🔊 / 🔇` en cabecera:
- Giro de cable (*blip*), interruptor de capa (*escáner*), reparar topo/agua (*zap* ascendente), pulso de luz (escala ascendente), corte de señal (*boing* simpático) y fanfarria chiptune de victoria.

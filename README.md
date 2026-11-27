# Adamo Fiber Quest — KEYCOM-90

Juego web educativo, retro 16-bit y 100% táctil creado para el **Día de las Familias de Adamo Telecom**. Combina la mecánica clásica de *Pipe Mania* con las capas GIS de **KeyCom (Keypro)** para conectar pueblos y familias con fibra óptica de hasta **10.000 Mb**.

👉 **Jugar ahora:** https://dtorrejon.github.io/adamo-fiber-quest/

## Características
- **Cero dependencias y carga instantánea:** HTML5, CSS3 y JavaScript Vanilla en 3 archivos (`index.html`, `style.css`, `game.js`), con gráficos SVG/Canvas procedurales y audio 8-bit sintetizado con Web Audio API.
- **Jugable en cualquier pantalla:** Diseño responsive optimizado para móvil (vertical/horizontal), tablet y ordenador.
- **Capas GIS de KeyCom en tiempo real:**
  - `🗺️ MAPA`: Alterna entre el mapa del terreno y el plano técnico GIS.
  - `🔍 SUBSUELO`: Modo Rayos X para detectar rocas/tuberías bloqueantes y reparar averías (topos traviesos y conductos inundados).
  - `⚡ RED FIBRA`: Ilumina en vivo hasta dónde llega la señal desde la Central OLT.
- **Para todos los públicos:** Campaña progresiva de **6 niveles** (de 5x5 a 7x7), **estrellas opcionales** por eficiencia sin reloj punitivo, y **Modo Infinito** procedural al terminar la historia.
- **Carnet Oficial GIS de Adamo:** Personalizable con nombre y avatar, descargable en PNG y compartible desde el móvil.

## Estructura del repositorio
- `index.html` — Estructura de la consola retro KEYCOM-90 y modales.
- `style.css` — Estética 16-bit, animaciones de fibra neón y layout adaptativo.
- `game.js` — Motor de cuadrícula + BFS, generador procedural, gráficos SVG/Canvas y sintetizador 8-bit.
- `PROMPT.md` — Prompt de diseño refinado usado como especificación del juego.

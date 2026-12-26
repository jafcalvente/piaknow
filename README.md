# PiaKnow

Aplicación web **100 % frontend** para aprender y mejorar tocando el piano, inspirada en Flowkey y los vídeos de barras cayendo, con teclado completo de **88 teclas** (`La0`–`Do8` / `A0`–`C8`).

## Características

- **Teclado interactivo de 88 teclas (`La0`–`Do8`)** con proporciones acústicas y vista alternable entre **`88 teclas`** y **`Zoom canción`**.
- **Idioma configurable (`ES` / `EN`)** y **nomenclatura configurable:** **`Do-Re-Mi`** por defecto (respetando bemoles como `Mib`, `Solb`, `Sib`), con cambio rápido a **`C-D-E`** u **`Oculto`**.
- **Barras cayendo a 60 fps** en Canvas HiDPI alineadas al píxel con las teclas, diferenciando mano derecha (cian) e izquierda (violeta) y marcando compases y bucle A–B.
- **Partitura tradicional sincronizada** (OpenSheetMusicDisplay) en doble pentagrama sobre papel claro, con cursor en tiempo real, zoom y opción de colapsar (se deshabilita automáticamente si una pieza no puede renderizarse).
- **Sonido de piano acústico real** (`SplendidGrandPiano` mediante `smplr`) con caché local (`CacheStorage`) y síntesis Web Audio de respaldo mientras cargan las muestras o sin conexión, más metrónomo integrado.
- **Conexión USB-MIDI / Bluetooth MIDI** (Web MIDI API en Chrome, Edge o Brave) con opción de desactivar el audio web al tocar MIDI para evitar eco.
- **Importación local (solo piano):** admite `.musicxml`, `.xml`, `.mxl` y `.mid`/`.midi` sin subir nada a ningún servidor. Si un archivo MusicXML incluye pentagramas de voz o guitarra, los omite y conserva únicamente el piano.
- **Herramientas de práctica:** Reproducir/Pausa (`Espacio`), Reiniciar (`R`), salto por compases (`←` / `→`), control de velocidad (`25 %–150 %`), manos separadas (**MI / MD**), **Bucle A–B** y **Modo Espera**.
- **4 piezas integradas:** *Para Elisa (Für Elise)*, *Preludio en Do Mayor (BWV 846)*, *Minueto en Sol Mayor* y *Estudio en Mib Menor (6 bemoles, ♩=100)*.

## Desarrollo local

```bash
npm install
npm run dev
```

Abre la URL local que muestre Vite (normalmente `http://localhost:5173/`) en **Google Chrome**, **Edge** o **Brave** para usar Web MIDI.

## Importar partituras en PDF (Audiveris local)

Para convertir PDFs directamente desde PiaKnow (tanto en `http://localhost:5173/` como desde GitHub Pages en **tu propio Mac**), instala [Audiveris](https://github.com/Audiveris/audiveris/releases) en `/Applications/Audiveris.app` y arranca el microservicio local:

```bash
npm run omr-server
```

* Escucha **exclusivamente en `127.0.0.1:3001`** (inaccesible desde internet o tu red local).
* Acepta peticiones CORS solo de `localhost` / `127.0.0.1` y `https://jafcalvente.github.io`.
* Valida la cabecera `%PDF-`, limita a 25 MB, ejecuta Audiveris sin shell y elimina los archivos temporales automáticamente.
* Una vez convertido un PDF, puedes pulsar **Descargar .mxl** en la barra de la partitura para reutilizarlo siempre en modo 100 % frontend.

## Pruebas y build de producción

```bash
npm test
npm run build
```

## Despliegue en GitHub Pages

El proyecto incluye el workflow [deploy-pages.yml](.github/workflows/deploy-pages.yml) y `base: './'` en `vite.config.ts`. Al subir la rama `main` a GitHub y activar **Settings → Pages → Source: GitHub Actions**, la app se publica automáticamente por HTTPS (compatible con Web MIDI y `CacheStorage`).

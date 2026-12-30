<div align="center">

# downly.

**Todas tus plataformas. Un solo lugar.**

Descargador de videos multiplataforma, simple y gratuito, con la calidad que elijas.

**— by Provi —**

[![YouTube](https://img.shields.io/badge/YouTube-FF0033?style=flat-square&logo=youtube&logoColor=white)](https://www.youtube.com/)
[![TikTok](https://img.shields.io/badge/TikTok-111111?style=flat-square&logo=tiktok&logoColor=white)](https://www.tiktok.com/)
[![Instagram](https://img.shields.io/badge/Instagram-E1306C?style=flat-square&logo=instagram&logoColor=white)](https://www.instagram.com/)
[![X](https://img.shields.io/badge/X-141414?style=flat-square&logo=x&logoColor=white)](https://x.com/)
[![Twitch](https://img.shields.io/badge/Twitch-9146FF?style=flat-square&logo=twitch&logoColor=white)](https://www.twitch.tv/)
[![Kick](https://img.shields.io/badge/Kick-53FC18?style=flat-square&logo=kick&logoColor=black)](https://kick.com/)

[**Ver archivos del proyecto →**](https://github.com/Proviuy/downly)

</div>

## ¿Qué es Downly?

Una aplicación web que reúne seis plataformas en una sola interfaz. Cada red social tiene sus propios colores, con un diseño minimalista y pensado para computadoras y celulares.

## ¿Qué puedo hacer?

- Pegar un enlace y detectar automáticamente a qué plataforma pertenece.
- Consultar los formatos y resoluciones disponibles del archivo original.
- Elegir la calidad, el formato y los FPS cuando la fuente los ofrece.
- Descargar videos propios o con autorización sin agregar una marca de agua. Si la fuente tiene una marca incorporada, Downly no la elimina.
- Cambiar entre YouTube, TikTok, Instagram, X, Twitch y Kick sin recargar la página.

## Cómo usarlo

La interfaz funciona como vista previa en un alojamiento estático. Para consultar y descargar videos reales, esta primera versión necesita ejecutar el motor local en tu computadora.

### Requisitos

- Python 3.10 o superior.
- FFmpeg instalado y disponible en el PATH para combinar formatos de video y audio cuando la fuente los entrega por separado.
- Una conexión a internet.

### Instalación

```bash
git clone https://github.com/Proviuy/downly.git
cd downly
python -m venv .venv
```

Activá el entorno virtual:

- Windows: `.venv\Scripts\activate`
- macOS/Linux: `source .venv/bin/activate`

```bash
python -m pip install -r requirements.txt
python server.py
```

Abrí **http://127.0.0.1:8765** en tu navegador. Pegá un enlace, confirmá que tenés permiso para descargar ese contenido y elegí una de las opciones disponibles.

### Estado de la primera versión

- La interfaz, la detección de plataforma y el selector de formatos están implementados.
- El motor local está preparado para consultar las seis plataformas usando yt-dlp. La compatibilidad real depende de cada video, los cambios de la plataforma y los requisitos del extractor (por ejemplo, algunas fuentes pueden necesitar dependencias adicionales).
- No se pueden prometer todas las calidades de todos los videos: se muestran los formatos compatibles que devuelve la fuente, con un límite inicial de 1 GB y dos horas por video.
- No admite transmisiones en vivo, listas, contenido restringido ni eliminación de marcas de agua incorporadas.
- GitHub Pages solo aloja la interfaz, no ejecuta el motor Python. Para compartir un descargador funcional por internet habrá que preparar un servicio independiente con acceso controlado. No se debe exponer este motor local directamente a internet.

## ¿Por qué hice esto?

Me gusta crear aplicaciones que resuelvan problemas de mi día a día. Quería reunir los videos de distintas redes en un solo lugar, sin tener que usar una página diferente para cada plataforma.

No soy programador; desarrollo mis proyectos con ayuda de la IA y los comparto por si a alguien más le sirven.

## Sobre el proyecto

Proyecto independiente y sin fines de lucro. No está afiliado a las plataformas mencionadas. Utilizá Downly únicamente para contenido que tengas derecho a descargar y de acuerdo con las condiciones de cada servicio.

Los logos de las redes se muestran mediante [Simple Icons](https://simpleicons.org/); pertenecen a sus respectivos titulares.

---

<div align="center">

Hecho en Uruguay 🇺🇾 · **by Provi**

[@provi.uy](https://instagram.com/provi.uy) · [Más proyectos](https://github.com/Proviuy)

</div>

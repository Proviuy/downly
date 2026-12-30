# downly. — Escritorio

Edición portable para Windows 10/11 de 64 bits, independiente de la página web de Downly.

- Ventana propia sin barra de título de Windows, con esquinas redondeadas y controles de minimizar/cerrar.
- Seis plataformas con sus colores y el logo original.
- Detección de enlaces, lista de formatos compatibles, carpeta de salida configurable, progreso y cancelación.
- Motor local: no necesita Render, Railway ni Python instalado por el usuario.
- Aplicación gratuita para contenido propio o expresamente autorizado. No elimina marcas de agua incorporadas ni accede a contenido restringido.

## Ejecutar

Descargá el artefacto de Windows desde [GitHub Actions](https://github.com/Proviuy/downly/actions), extraé el ZIP y abrí el ejecutable portable. No requiere instalación de Python.

La primera compilación no está firmada con certificado comercial. Verificá siempre que el archivo provenga de este repositorio oficial.

## Desarrollo

Compilación Windows mediante GitHub Actions. Dependencias: Electron, yt-dlp (binario autónomo), FFmpeg y Node.js (motor de JavaScript incluido en el paquete). 

La compatibilidad real de descarga depende de las plataformas y de los archivos disponibles. Los formatos sin video o con DRM se excluyen; la aplicación combina video y audio con FFmpeg cuando la fuente permite disponer de ambos.

La versión de escritorio no modifica la interfaz de GitHub Pages.

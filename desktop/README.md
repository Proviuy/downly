# downly. — Escritorio 1.1

Edición para Windows 10/11 de 64 bits.

- Ventana propia, oscura, con esquinas redondeadas.
- Seis plataformas y un selector de una opción por resolución disponible, MP4 a 60 fps.
- Si el original tiene menos de 60 fps, se convierte la frecuencia sin inventar detalle.
- Carpeta de salida, progreso y cancelación. El instalador evita descomprimir la aplicación en cada apertura.
- Herramientas locales PDF ↔ Word (texto editable, sin OCR y sin reproducción fiel del diseño), edición de páginas PDF y PDF ↔ JPEG.

## Instalar

Descargá [el instalador oficial](https://github.com/Proviuy/downly/releases/latest/download/Downly-Windows-x64-Setup.exe), ejecutalo y seguí las instrucciones. Abrí Downly desde el escritorio o Inicio. No requiere instalar Python, Node.js ni usar un servidor. La compilación no está firmada con un certificado comercial; usá únicamente el repositorio oficial.

## Desarrollo

Compilación en Windows mediante GitHub Actions. Electron, yt-dlp, FFmpeg y Node.js se incluyen en el paquete; también se incorporan las bibliotecas de documentos para trabajar sin conexión. Las herramientas PDF no envían tus archivos a servidores. Las descargas de video requieren Internet y dependen de lo que la plataforma permita obtener. Usá contenido propio o autorizado. No se eliminan marcas de agua ya grabadas ni se accede a contenido restringido.

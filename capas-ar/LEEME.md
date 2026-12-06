# Capas AR

Aplicación web de realidad aumentada que muestra el encapsulado de una petición HTTP en las 5 capas de TCP/IP.
Práctica 3 de Interfaces de Usuario (P3.19).

## Cómo funciona

- Se apunta con el móvil a `assets/tarjeta.png` (impresa o en la pantalla del ordenador).
- Todo se ejecuta en el navegador: las librerías están en `libs/` y la imagen de la cámara no sale del dispositivo.
- Tecnología: MindAR 1.2.5 (reconocimiento de imágenes) + A-Frame 1.5.0 (escena 3D).

## Publicarla en GitHub Pages (gratis)

1. Crea un repositorio público en GitHub, por ejemplo `capas-ar`.
2. Sube **el contenido de esta carpeta** (que `index.html` quede en la raíz del repositorio).
3. En el repositorio: Settings › Pages › Source: «Deploy from a branch» › rama `main`, carpeta `/ (root)` › Save.
4. En un par de minutos estará en `https://TU-USUARIO.github.io/capas-ar/`.

La cámara solo funciona con HTTPS, y GitHub Pages ya lo da.

## Probarla en el ordenador

Desde esta carpeta: `python -m http.server 8000` y abre `http://localhost:8000`.
En `localhost` el navegador también permite la cámara, así que puedes probarla con la webcam enseñándole la tarjeta en el móvil.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `index.html` | Pantallas y escena de RA |
| `app.js` | Lógica: capas, fichas, cuestionario |
| `estilos.css` | Estilos de la interfaz |
| `assets/tarjeta.png` | Tarjeta-marcador |
| `assets/tarjeta.mind` | Tarjeta compilada para MindAR |
| `libs/` | A-Frame y MindAR (copias locales) |

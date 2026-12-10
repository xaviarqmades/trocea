# Trocea vídeos

App web instalable (PWA) para iPhone que, sin subir nada a ningún sitio:

1. Corta vídeos MP4/MOV en partes de menos de 29 MB sin recomprimir (cada parte empieza en un fotograma clave).
2. Transcribe el audio con Whisper (base, int8) en el propio móvil, detectando el idioma.
3. Guarda las partes, la transcripción con tiempos (`.txt`) y los subtítulos (`.srt`) de una vez con la hoja de compartir de iOS («Guardar en Archivos»).

## Instalar en el iPhone
Abre la dirección de GitHub Pages en Safari → botón Compartir → «Añadir a pantalla de inicio».

## Créditos
- Modelo: [openai/whisper-base](https://huggingface.co/openai/whisper-base) (MIT), versión ONNX de [onnx-community/whisper-base](https://huggingface.co/onnx-community/whisper-base).
- Motor: [Transformers.js](https://github.com/huggingface/transformers.js) 3.8.1 y ONNX Runtime Web (Apache-2.0).

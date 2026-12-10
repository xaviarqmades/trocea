# Cómo reconstruir la carpeta completa de la app

Esta copia contiene el código propio de la app (index.html, worker.js, sw.js, manifest, iconos).
Faltan los archivos grandes de terceros, que se descargan así desde la raíz de la app:

```bash
# Motor (Transformers.js 3.8.1 + ONNX Runtime Web)
npm pack @huggingface/transformers@3.8.1 && tar xzf huggingface-transformers-3.8.1.tgz
cp package/dist/transformers.min.js package/dist/ort-wasm-simd-threaded.jsep.mjs package/dist/ort-wasm-simd-threaded.jsep.wasm .
rm -rf package huggingface-transformers-3.8.1.tgz

# Modelo Whisper base (int8)
B=https://huggingface.co/onnx-community/whisper-base/resolve/main
mkdir -p models/whisper-base/onnx
for f in config.json generation_config.json preprocessor_config.json tokenizer.json tokenizer_config.json \
         onnx/encoder_model_quantized.onnx onnx/decoder_model_merged_quantized.onnx; do
  curl -sfL -o models/whisper-base/$f $B/$f
done
touch .nojekyll
```

Tamaños esperados: encoder 23201314 bytes, decoder 53693315 bytes, ort wasm 21596019 bytes (worker.js los usa para la barra de progreso).
Después: subir todo a la rama main del repositorio y activar GitHub Pages (Settings → Pages → Deploy from a branch → main / root).

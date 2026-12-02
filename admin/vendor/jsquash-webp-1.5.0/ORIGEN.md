# Codificador WebP

Archivos procedentes de [@jsquash/webp 1.5.0](https://www.npmjs.com/package/@jsquash/webp/v/1.5.0), derivados de Squoosh. Se copiaron sin cambios `meta.js` y la pareja `codec/enc/webp_enc.js` y `codec/enc/webp_enc.wasm`, junto a las licencias de la distribución. La función `version()` del binario devuelve `0x010100` (libwebp 1.1.0). `codec/PATENTS` proviene de [libwebp v1.1.0](https://github.com/webmproject/libwebp/blob/v1.1.0/PATENTS).

- Licencias Apache 2.0 (jSquash/Squoosh) y BSD de tres cláusulas (libwebp).
- Integridad npm del tarball `sha512-KggLoj2MnRSfIqTeKe1EmbljTX2vuV7mh79k89PCL1pyqiDULcPM1L47twxXt0hkb68F70bXiL31MxsuoZtKFw==`.
- SHA-256 del WASM `b6085bb6702f144e9dc6016d58d230b34a84976bf0d080b7390b4b4b137d6ab7`.

Se usa únicamente el codificador de un hilo, sin SIMD ni memoria compartida. El trabajador recibe píxeles RGBA previamente decodificados por el navegador y el panel vuelve a decodificar el resultado con el navegador. La distribución local solo incluye los archivos del codificador. El trabajador carga sus recursos desde el mismo origen.

#!/usr/bin/env bash
# Baja los modelos del lector de partituras («Leer notas y acordes») a public/omr/<sha256>/<archivo>, que es donde los busca homr-web.
# Cada archivo se verifica contra su SHA-256: si no coincide, falla. Es idempotente (lo que ya está bien no se vuelve a bajar).
# No van al repositorio (public/omr/ está en .gitignore): los baja el deploy y los usa el navegador la primera vez que se lee una partitura.
# Origen: homr 0.7.0 (AGPL-3.0) y rapidocr 3.9.2 (Apache-2.0), tal como los publica homr-web (ver public/licenses/).
set -euo pipefail
cd "$(dirname "$0")/.."
destino=public/omr
mkdir -p "$destino"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

HOMR=https://github.com/liebharc/homr/releases/download/onnx_checkpoints
SEG=segnet_308-3296ccd40960f90ca6ab9c035cca945675d30a0f
ENC=encoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903
DEC=decoder_pytorch_model_396-f6feedb42ff90087d898b0941a55d040fa6b2903

# archivo  sha256
modelos=(
  "$SEG.onnx 6ed36640db4ef5d223098b6d5efe4eda97c66b24a2c72faab8a018c749003a8d"
  "$ENC.onnx 4c16df852b3789f2676b0d49f0545dab0740e4005f7b472c5252add642f5d5eb"
  "$DEC.onnx 3e10fd5ae52d0b86792721922fcd954c283a7ed365de7446425bdabe38f3e57d"
  "PP-OCRv6_det_small.onnx 090f04abcd9d9a7498bc4ebf677e4cb9bdce1fe4197ddb7e529f1ef44e1ff94f"
  "ch_ppocr_mobile_v2.0_cls_mobile.onnx e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c"
  "PP-OCRv6_rec_small.onnx 6f327246b50388f3c176ae304bd95767ea6dc0c9ae92153ef8cbe210b3c14884"
  "tab-digits-037fac028e12.onnx 037fac028e121b4d133e5f6bcd1099a1914e692e68ed90f7d3e1bb94d5bdcda3"
)

falta=0
for m in "${modelos[@]}"; do
  read -r f h <<<"$m"
  [ -f "$destino/$h/$f" ] || falta=1
done
if [ "$falta" = 0 ]; then echo "modelos del lector de partituras: ya están"; exit 0; fi

bajar() { curl --fail --silent --show-error --location --retry 3 --output "$2" "$1"; }

echo "bajando los modelos de homr…"
for stem in "$SEG" "$ENC" "$DEC"; do
  bajar "$HOMR/$stem.zip" "$tmp/$stem.zip"
  unzip -q -o -j "$tmp/$stem.zip" -d "$tmp/out"
done
echo "bajando los modelos de texto (rapidocr)…"
rueda="$(curl --fail --silent --show-error --location https://pypi.org/pypi/rapidocr/3.9.2/json | python3 -c 'import sys,json; print([u["url"] for u in json.load(sys.stdin)["urls"] if u["filename"].endswith(".whl")][0])')"
bajar "$rueda" "$tmp/rapidocr.whl"
unzip -q -o -j "$tmp/rapidocr.whl" 'rapidocr/models/*.onnx' -d "$tmp/out"
echo "bajando el clasificador de dígitos (homr-web)…"
bajar https://github.com/jymen/homr-web/releases/download/models-homr0.7.0/tab-digits-037fac028e12.onnx "$tmp/out/tab-digits-037fac028e12.onnx"

for m in "${modelos[@]}"; do
  read -r f h <<<"$m"
  real="$(sha256sum "$tmp/out/$f" | cut -d' ' -f1)"
  if [ "$real" != "$h" ]; then echo "el hash de $f no coincide (esperado $h, llegó $real)" >&2; exit 1; fi
  mkdir -p "$destino/$h"
  cp "$tmp/out/$f" "$destino/$h/$f"
done
echo "listo: $(du -sh "$destino" | cut -f1) en $destino"

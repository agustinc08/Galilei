#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${RUNNER_OS:-}" == Linux ]]
[[ "$GITHUB_REF" == refs/heads/feature/galilei-final-stability-certification ]]
root="$(mktemp -d "${RUNNER_TEMP:?}/galilei-recognition.XXXXXXXX")"
out="$RUNNER_TEMP/galilei-recognition"
mkdir "$root/ocr" "$out"
sudo apt-get update -qq
sudo apt-get install -y -qq tesseract-ocr tesseract-ocr-spa poppler-utils
export OCR_ENABLED=true OCR_TEMP_DIR="$root/ocr" TMPDIR="$root/ocr" OMP_THREAD_LIMIT=1
export OCR_ENGINE_PATH="$(command -v tesseract)" OCR_RENDERER_PATH="$(command -v pdftoppm)"
export OCR_TESSDATA_DIR="$(dirname "$(find /usr/share/tesseract-ocr -name spa.traineddata -print -quit)")"
[[ -f "$OCR_TESSDATA_DIR/spa.traineddata" && -f "$OCR_TESSDATA_DIR/configs/tsv" ]]
base=82d599ac60c5ef0138b073dbee80d83dac429938
git fetch --no-tags --depth=1 origin "$base"
git diff --exit-code "$base" HEAD -- server/src/corpus/document-text-extractor.ts server/src/corpus/document-format-detector.ts
git show "$base:server/src/corpus/document-local-processors.ts" > "$root/reference.ts"
cd server
node - "$root/reference.ts" <<'NODE'
const fs=require('node:fs'),ts=require('typescript');
const js=ts.transpileModule(fs.readFileSync(process.argv[2],'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2023,esModuleInterop:true}
});
fs.writeFileSync('dist/src/corpus/document-local-processors.reference.js',js.outputText,{flag:'wx'});
NODE
for suite in development reserved; do
  for version in baseline candidate; do
    node scripts/dev/ocr-benchmark.cjs "$suite" "$version" "$out"
  done
  node scripts/dev/ocr-acceptance.cjs "$suite" "$out"
done

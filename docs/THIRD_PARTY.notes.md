## Notes on licences

- Read from the LICENSE file itself before adding (2026-12-13): EdgeParse 0.3.2 (Apache-2.0, github.com/raphaelmansuy/edgeparse), RapidOCR 3.10.1 (Apache-2.0; its MODEL_LICENSES.md states every bundled or registered model is Apache-2.0, weights from PaddleOCR). opencv-python-headless, shapely, pyclipper, omegaconf and colorlog came with RapidOCR and declare Apache-2.0, BSD or MIT.
- python-pptx 1.0.2 (MIT): last release 2024-08-07, more than 12 months ago. Kept because it was already installed (MarkItDown's PPTX reader uses it) and it beat Docling's PPTX reader on our test deck (it keeps speaker notes; Docling did not).
- crewai, crewai-core, crewai-cli declare no licence in their metadata; the LICENSE file in github.com/crewAIInc/crewAI is MIT.
- For the owner to decide, already present before this work: @img/sharp-libvips (LGPL-3.0-or-later, development only, through sharp for portraits), axe-core (MPL-2.0, development only), certifi (MPL-2.0, through the Python HTTP clients). None is GPL or AGPL; none was added here.
- Measured, not added: Docling 2.158.0 (MIT; its table model is also tagged CDLA-Permissive-2.0, not on the accepted list), opendataloader-pdf 2.6.0 (Apache-2.0; needs Java), EasyOCR 1.7.2 (last release 2024-09-24). Never added: PyMuPDF, PyMuPDF4LLM, MinerU.

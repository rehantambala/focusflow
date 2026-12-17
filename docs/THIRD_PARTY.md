# Third-party software

Written by `node scripts/licences.mjs` from the packages installed on 2026-12-17. Licences are as each package declares them; where a licence was read from the LICENSE file itself before adding a package, the note says so.
Accepted: MIT, Apache-2.0, BSD, ISC (and public-domain equivalents). GPL and AGPL are refused. Never added: PyMuPDF, PyMuPDF4LLM, MinerU.

## Client (`client/`)

| Package | Version | Licence | Use |
|---|---|---|---|
| @fontsource-variable/archivo | 5.3.1 | OFL-1.1 | Display type |
| @fontsource/barlow-condensed | 5.3.1 | OFL-1.1 | Condensed labels |
| @fontsource/noto-sans-devanagari | 5.3.2 | OFL-1.1 | Hindi text |
| @fontsource/noto-sans-telugu | 5.3.1 | OFL-1.1 | Telugu text |
| @fontsource/source-sans-3 | 5.3.2 | OFL-1.1 | Body text |
| gsap | 3.15.1 | Standard 'no charge' license: https://gsap.com/standard-license. | Landing page motion: ScrollTrigger and SplitText |
| katex | 0.19.1 | MIT | Formulas |
| react | 18.3.1 | MIT | Interface |
| react-dom | 18.3.1 | MIT | Interface |
| react-markdown | 10.1.0 | MIT | Summaries and notes |
| rehype-katex | 7.0.1 | MIT | Formulas in Markdown |
| rehype-sanitize | 6.0.0 | MIT | Removes unsafe HTML from model text |
| remark-math | 6.0.0 | MIT | Formulas in Markdown |
| socket.io-client | 4.8.4 | MIT | Study rooms, upload progress |
| @eslint/js (dev) | 9.39.5 | MIT | Lint (development) |
| @vitejs/plugin-react (dev) | 4.7.0 | MIT | Build (development) |
| axe-core (dev) | 4.14.1 | MPL-2.0 | Accessibility checks (development) |
| eslint (dev) | 9.39.5 | MIT | Lint (development) |
| eslint-plugin-react (dev) | 7.37.5 | MIT | Lint (development) |
| eslint-plugin-react-hooks (dev) | 7.1.1 | MIT | Lint (development) |
| globals (dev) | 17.15.0 | MIT | Lint (development) |
| sharp (dev) | 0.35.6 | Apache-2.0 | Portrait processing (development) |
| vite (dev) | 6.4.6 | MIT | Build (development) |

All 393 installed packages by licence: MIT 343, Apache-2.0 17, ISC 13, BSD-2-Clause 7, OFL-1.1 5, BSD-3-Clause 2, LGPL-3.0-or-later 1, Apache-2.0 AND LGPL-3.0-or-later AND MIT 1, Python-2.0 1, MPL-2.0 1, CC-BY-4.0 1, Standard 'no charge' license: https://gsap.com/standard-license. 1.

Not on the accepted list, to review: @img/sharp-libvips-darwin-arm64 1.3.5 (LGPL-3.0-or-later); axe-core 4.14.1 (MPL-2.0); gsap 3.15.1 (Standard 'no charge' license: https://gsap.com/standard-license.).

## API (`server/`)

| Package | Version | Licence | Use |
|---|---|---|---|
| @aws-sdk/client-s3 | 3.1188.0 | Apache-2.0 | File storage on S3 |
| @langchain/core | 1.5.6 | MIT | Retriever and document types for Ask my notes |
| @langchain/langgraph | 1.8.1 | MIT | Upload and timetable steps as graphs |
| @langchain/langgraph-checkpoint-mongodb | 2.0.0 | MIT | Keeps each step in MongoDB |
| bcryptjs | 2.4.3 | MIT | Password hashes |
| cors | 2.8.6 | MIT | Cross-origin rules |
| dotenv | 16.6.1 | BSD-2-Clause | Settings from .env |
| express | 4.22.3 | MIT | HTTP API |
| express-async-errors | 3.1.1 | ISC | Errors in async routes |
| express-rate-limit | 8.7.6 | MIT | Rate limits |
| google-auth-library | 10.9.1 | Apache-2.0 | Google sign-in |
| helmet | 8.3.1 | MIT | Security headers |
| jsonwebtoken | 9.0.3 | MIT | Sign-in tokens |
| mongoose | 9.13.4 | MIT | MongoDB |
| multer | 2.5.0 | MIT | Uploads |
| socket.io | 4.8.4 | MIT | Study rooms, upload progress |
| ts-fsrs | 5.4.2 | MIT | Review scheduling |
| youtube-transcript | 1.3.1 | MIT | YouTube captions |
| @eslint/js (dev) | 9.39.5 | MIT | Lint (development) |
| eslint (dev) | 9.39.5 | MIT | Lint (development) |
| globals (dev) | 17.15.0 | MIT | Lint (development) |
| socket.io-client (dev) | 4.8.4 | MIT | Study rooms, upload progress |

All 301 installed packages by licence: MIT 230, Apache-2.0 49, ISC 9, BSD-2-Clause 8, BSD-3-Clause 3, Python-2.0 1, 0BSD 1.

Every installed package is on the accepted list.

## Agents service (`agents/`, Python)

| Package | Version | Licence | Use |
|---|---|---|---|
| crewai | 1.15.51 | UNKNOWN | Summariser and quiz agents |
| google-genai | 3.9.0 | Apache-2.0 | Gemini client |
| autogen-agentchat | 0.7.5 | MIT | Plan explanation |
| autogen-ext | 0.7.5 | MIT | Plan explanation |
| fastapi | 0.167.0 | MIT | Agents HTTP service |
| pydantic | 2.12.5 | MIT | Request schemas |
| uvicorn | 0.56.0 | BSD-3-Clause | Agents HTTP server |
| tiktoken | 0.14.0 | MIT | Token counts |
| python-dotenv | 1.2.4 | BSD-3-Clause | Settings from .env |
| markitdown | 0.1.10 | MIT | DOCX, PPTX and spreadsheet text |
| pypdfium2 | 5.15.2 | BSD-3-Clause, Apache-2.0, dependency licenses | PDF text layer and page pictures |
| edgeparse | 0.3.2 | Apache-2.0 | Layout engine: headings, tables, columns |
| rapidocr | 3.10.1 | Apache-2.0 | Local OCR for pages without text |
| onnxruntime | 1.32.0 | MIT | Runs the local OCR models and the topic tagger |
| python-pptx | 1.0.2 | MIT | Speaker notes and tables in PPTX |
| openpyxl | 3.1.5 | MIT | XLSX stored values |
| tokenizers | 0.23.3 | Apache-2.0 | Tokeniser of the topic tagger |
| huggingface_hub | 2.7.0 | Apache-2.0 | Fetches the topic tagger's model |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | Vectors of the topic tagger |

All 151 installed packages by licence: MIT 62, Apache-2.0 40, BSD-3-Clause 19, BSD 7, UNKNOWN 3, BSD-2-Clause 3, PSF-2.0 3, MIT OR Apache-2.0 2, ISC 1, BSD-3-Clause, Apache-2.0, dependency licenses 1, BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 1, Apache-2.0 OR BSD-3-Clause 1, Apache-2.0 OR BSD-2-Clause 1, MIT-CMU 1, MPL-2.0 AND MIT 1, Apache-2.0 AND CNRI-Python 1, MIT-0 1, MPL-2.0 1, OSI Approved OR MIT 1, Apache-2.0 AND MIT 1.

Not on the accepted list, to review: crewai-core 1.15.51 (UNKNOWN); certifi 2026.11.20 (MPL-2.0); crewai 1.15.51 (UNKNOWN); crewai-cli 1.15.51 (UNKNOWN).

## Notes on licences

- **gsap 3.15.1** (client, landing page only). Exact name: **Standard "No Charge" GSAP License**, https://gsap.com/standard-license, copyright Webflow, effective 30 April 2025, last modified 30 May 2025; read on 2026-12-16. It is not an open-source licence, so it is outside the accepted list and was added on the owner's instruction. The package holds no LICENSE file and points to that page. It permits use "on any website, web application, or digital interface", free of charge and commercially. It forbids use in tools that let people build animations visually without code in competition with Webflow, and removing the copyright notices; FocusFlow does neither, and the build keeps the notices. Webflow may amend it for later versions and may end it on a breach. The page source still holds an older summary, commented out and not shown, that barred products whose users pay; the terms now in force have no such limit. Read the page again before charging users or upgrading.

- Read from the LICENSE file itself before adding (2026-12-13): EdgeParse 0.3.2 (Apache-2.0, github.com/raphaelmansuy/edgeparse), RapidOCR 3.10.1 (Apache-2.0; its MODEL_LICENSES.md states every bundled or registered model is Apache-2.0, weights from PaddleOCR). opencv-python-headless, shapely, pyclipper, omegaconf and colorlog came with RapidOCR and declare Apache-2.0, BSD or MIT.
- python-pptx 1.0.2 (MIT): last release 2024-08-07, more than 12 months ago. Kept because it was already installed (MarkItDown's PPTX reader uses it) and it beat Docling's PPTX reader on our test deck (it keeps speaker notes; Docling did not).
- crewai, crewai-core, crewai-cli declare no licence in their metadata; the LICENSE file in github.com/crewAIInc/crewAI is MIT.
- For the owner to decide, already present before this work: @img/sharp-libvips (LGPL-3.0-or-later, development only, through sharp for portraits), axe-core (MPL-2.0, development only), certifi (MPL-2.0, through the Python HTTP clients). None is GPL or AGPL; none was added here.
- Measured, not added: Docling 2.158.0 (MIT; its table model is also tagged CDLA-Permissive-2.0, not on the accepted list), opendataloader-pdf 2.6.0 (Apache-2.0; needs Java), EasyOCR 1.7.2 (last release 2024-09-24). Never added: PyMuPDF, PyMuPDF4LLM, MinerU.
- openpyxl 3.1.5 (MIT; LICENCE.rst read in the installed package): last release 2024-06-28, more than 12 months ago. Already installed. Compared with MarkItDown's xlsx extra (pandas and openpyxl): that loads each whole sheet through pandas with no row cap, while openpyxl's read-only mode with `data_only=True` and `keep_links=False` streams rows, so the 2,000-row and 50-column limits stop reading early and no formula or external link is evaluated. openpyxl directly was chosen; pandas is not used for this.
- Topic tagger model (2026-12-17): **multilingual-e5-small**, 8-bit ONNX, fetched on first use and not kept in this repository. Its model repository holds no LICENSE file; the model card declares MIT, and the LICENSE file of the authors' code (github.com/microsoft/unilm) was read and is MIT. No package was added: onnxruntime (MIT), tokenizers (Apache-2.0), huggingface_hub (Apache-2.0) and numpy (BSD-3-Clause) were already installed, their LICENSE files were read, and the last three are now pinned as direct needs. OSV listed no advisory for the four versions.
- Compared for the topic tagger, not chosen: paraphrase-multilingual-MiniLM-L12-v2 (Apache-2.0; does not list Telugu), potion-multilingual-128M (MIT; 512 MB, about 2.6 GB of memory in our run), snowflake-arctic-embed-m-v2.0 (Apache-2.0 by its card; slightly better on the tuning cards, but a 328 MB download and 1.26 GB of memory against 0.78 GB), bge-m3 (MIT; 2.3 GB, not run), LaBSE (Apache-2.0; 1.9 GB, not run). Rejected for its licence: embeddinggemma-300m (Gemma terms).
- fastembed 0.10.0 (Apache-2.0; LICENSE and NOTICE read on 2026-12-17; the Jina models its NOTICE names were not used): measured in a separate environment, not added. It gave the same tags as `agents/tagger.py` for the same model file, and would bring four packages (fastembed, loguru, mmh3, py_rust_stemmers). It returns the MiniLM vectors without scaling them to unit length, so they must be scaled before they are compared.
- LangGraph 1.8.1, its MongoDB checkpoint package 2.0.0 and LangChain core 1.5.6 (all MIT; each LICENSE file read on 2026-12-17; npm audit found nothing). They run in the API, where the upload steps, the call records and the allowance already are. They brought 22 packages. The umbrella package `langchain` was not added, as nothing here uses it, and the prebuilt agents (`createReactAgent`) are not used. LangSmith comes with LangChain core; its tracing is switched off in code, so nothing is sent to it.

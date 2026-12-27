# Security of the file-reading path

Date: 27 December 2026. Covers upload, extraction, local OCR and page reading. Line numbers are those of the day.

## Limits

| Limit | Value | Setting | Where |
|---|---|---|---|
| Bytes in one file | 50 MB | `MAX_UPLOAD_MB` | API: declared size `server/index.js:883`, multer `:80`. Agents: counted while it arrives `agents/service.py:304` |
| Bytes in one text field of the form | 100 kB, 6 fields, 1 file | none (fixed) | API `server/index.js:80` |
| Pages, slides or sections | 300 | `MAX_PAGES` | Agents child process `agents/extract.py:30`, checked before any page is read `:112`, `:234`, `:238` |
| Sheets, rows, columns, characters in a cell | 20, 2,000, 50, 200 | none (fixed) | Agents child process `agents/extract.py:15`, `:167` |
| Pixels in one picture | 50 megapixels | `MAX_MEGAPIXELS` (new; was 60, fixed, and absent for PDF) | Agents child process `agents/cascade.py:31`: an uploaded picture before it is decoded, a picture on a slide, and a picture in a PDF page before the page is drawn |
| Longest side of a page drawn for OCR | 2,800 pixels | none (new, fixed) | Agents child process `agents/cascade.py:21` |
| Pictures read on one slide | 4 | none (fixed) | Agents child process `agents/extract.py:258` |
| Office file unpacked, and parts | 200 MB, 2,000 | `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES` | Agents child process `agents/extract.py:48` |
| Seconds for one page | 30 | `PAGE_SECONDS` | Agents, which ends the child process `agents/service.py:344`, `:395` |
| Seconds for one file | 300 | `EXTRACT_SECONDS` | The same. The API waits 60 seconds longer `server/index.js:274` |
| Seconds to cut out or turn pages for the model | 60 | `EXTRACT_SECONDS` | Agents `agents/service.py:315` |
| Seconds for one model job | 170 | `AGENTS_JOB_TIMEOUT` | Agents `agents/service.py:36` |
| Memory of the reading process | 1,024 MB | `EXTRACT_MEMORY_MB` (was 1,536) | Agents child process, looked at every 0.1 s `agents/extract.py:328`. A single large request for memory can pass it for a moment |
| Memory of the API for one upload | the file itself, 50 MB | `MAX_UPLOAD_MB` | API `server/index.js:80` |
| Pages in one model call | 15 | none (fixed) | API `server/intake/ingest.js:8`; agents `agents/service.py:293` (was 20) |
| Characters kept from one page the model read | 12,000 | none (fixed) | Agents `agents/service.py:472` |
| Characters of text in one file | 1,500,000 | `MAX_CHARS` | API `server/index.js:749`, `:870` |
| Model calls for one file | 12 | `MAX_UPLOAD_CALLS` | API `server/index.js:742`, `:949` |
| Files read at the same time | 2, and 1 for each account | none (fixed) | Agents `agents/service.py:272` |
| Model calls at the same time, and waiting | 2, 50 | `AGENTS_CONCURRENCY`, `AGENTS_MAX_WAITING` | Agents `agents/service.py:46`, `:56` |
| Upload jobs at the same time | 8, and 2 for each account | `MAX_UPLOAD_JOBS` for the total | API `server/index.js:607`, `:67` |
| Files arriving at the same time | 4, and 1 for each account | `MAX_UPLOADS_IN_FLIGHT` for the total | API `server/index.js:882` |
| Uploads in one hour | 15 for each account, 120 for each address | none (fixed) | API `server/index.js:60`, `:55` |
| CPU of the reading process | none, apart from the time limits | none | |
| Disk used by temporary files | none, apart from 2 readers and 2 model jobs of 50 MB each | none | |

The page limit was asked for with a default of 500 where none existed. One of 300 existed and was kept, because it is the stricter of the two.

## Faults fixed

| Fault | How it was shown | Fix |
|---|---|---|
| An ordinary scan of two pages took more than 1 GB | `agents/tests/test_limits.py`: 1,160 MB | Lighter settings for the Latin reader, and the limit at 1,024 MB. Now about 700 MB with the same text. The Telugu reader takes up to 930 MB and is unchanged, because it loses confidence on a smaller page |
| A picture inside a PDF had no limit on its pixels, nor a page on the size it is drawn | The same file, with the limit turned down to 1 megapixel | `MAX_MEGAPIXELS`, `LONGEST`. Such a page is failed with its reason and is not sent to the model |
| The agents service took 20 pages in one reading call | The same file, with 16 pages | 15, as the API sends |
| Marks that reverse or hide text stayed in file and display names | `server/tests/security.test.mjs` | Removed by `plain`. The joiners that Hindi and Telugu need stay |

## Checked, no fault found

- A reader that hangs (test hook, page 2 of 6) is ended after `PAGE_SECONDS`; the other five pages are read, no process is left, and the temporary folder is empty.
- Type is decided by the name and the first bytes together, in the API (`checkFile`) and again in the child process (`check_magic`, `check_office`).
- The stored name is `<account id>/<upload id>-<name>`, where every character of the name except letters, digits, `_`, `.`, `-` and space becomes `_`, and at most 120 are kept. Eight hostile names (5,000 characters, `../`, absolute, a Windows path, control characters, a direction mark, `..`, no name) all stayed inside the account's folder. In the agents service the name is always `file.<type>`.
- Only pages marked "weak" go to the model (`readWeakPages`, `server/index.js`), in groups of `LIMITS.readBatch`. The one exception is the learner's own choice to have every page read, which marks all pages weak after the cost is shown.
- Page text and pictures are not written to a log. Every log call in `agents/*.py` and `server/` was read: they carry counts, ids, routes and kinds of error. `failed()` in `agents/service.py` also prints the message of a model error with the keys removed; no case was found in which that message holds page text, but the wording belongs to outside libraries.
- Text read from a page is placed inside a fence with a random mark, and the reply is rebuilt from known fields (`agents/tests/test_injection.py`, `test_service.py`).

## Not run

The set of hostile files (very large page counts and page sizes, pictures of many pixels and few bytes, encrypted, cut off and malformed PDFs, false types, expanding archives, active PDF content, a page picture that holds instructions) was **not run**: the tool that runs commands refused the script that makes them. No time, peak memory or outcome is therefore claimed for them. The unit tests cover, on small files, a false type, a cut-off PDF, 301 pages, an Office file that expands to 210 MB, and orders in the text of a PDF.

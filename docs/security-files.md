# Security of the file-reading path

Date: 27 December 2026. Covers upload, extraction, local OCR and page reading. Line numbers are those of the day.

## Limits

| Limit | Value | Setting | Where |
|---|---|---|---|
| Bytes in one file | 50 MB | `MAX_UPLOAD_MB` | API: declared size `server/index.js:883`, multer `:80`. Agents: counted while it arrives `agents/service.py:306` |
| Bytes in one text field of the form | 100 kB, 6 fields, 1 file | none (fixed) | API `server/index.js:80` |
| Pages, slides or sections | 300 | `MAX_PAGES` | Agents child process `agents/extract.py:32`, checked before any page is read `:114`, `:236`, `:240` |
| Sheets, rows, columns, characters in a cell | 20, 2,000, 50, 200 | none (fixed) | Agents child process `agents/extract.py:17`, `:169` |
| Pixels in one picture | 50 megapixels | `MAX_MEGAPIXELS` (new; was 60, fixed, and absent for PDF) | Agents child process `agents/cascade.py:32`: an uploaded picture before it is decoded, a picture on a slide, and a picture in a PDF page before the page is drawn |
| Longest side of a page drawn for OCR | 2,800 pixels | none (new, fixed) | Agents child process `agents/cascade.py:22` |
| Pictures read on one slide | 4 | none (fixed) | Agents child process `agents/extract.py:260` |
| Office file unpacked, and parts | 200 MB, 2,000 | `MAX_UNZIPPED_MB`, `MAX_ZIP_ENTRIES` | Agents child process `agents/extract.py:50` |
| Seconds for one page | 30 | `PAGE_SECONDS` | Agents, which ends the child process `agents/service.py:346`, `:397` |
| Seconds for one file | 300 | `EXTRACT_SECONDS` | The same. The API waits 60 seconds longer `server/index.js:274` |
| Seconds to cut out or turn pages for the model | 60 | `EXTRACT_SECONDS` | Agents `agents/service.py:317` |
| Seconds for one model job | 170 | `AGENTS_JOB_TIMEOUT` | Agents `agents/service.py:38` |
| Memory of the reading process | 1,024 MB | `EXTRACT_MEMORY_MB` (was 1,536) | Agents child process, looked at every 0.01 s `agents/extract.py:329`: on Linux what the process holds now, on macOS its peak. The highest seen with a hostile file is 1,065 MB |
| Memory of the API for one upload | the file itself, 50 MB | `MAX_UPLOAD_MB` | API `server/index.js:80` |
| Pages in one model call | 15 | none (fixed) | API `server/intake/ingest.js:8`; agents `agents/service.py:295` (was 20) |
| Characters kept from one page the model read | 12,000 | none (fixed) | Agents `agents/service.py:474` |
| Characters of text in one file | 1,500,000 | `MAX_CHARS` | API `server/index.js:749`, `:870` |
| Model calls for one file | 22 | `MAX_UPLOAD_CALLS` | API `server/index.js:742`, `:949` |
| Files read at the same time | 2, and 1 for each account | none (fixed) | Agents `agents/service.py:274` |
| Model calls at the same time, and waiting | 2, 50 | `AGENTS_CONCURRENCY`, `AGENTS_MAX_WAITING` | Agents `agents/service.py:48`, `:58` |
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
| A page that unpacks to 2 GB took 1,751 MB before the reader was ended | `test_limits.py`: 1,635 MB | Memory is looked at every 0.01 s; now 1,040 MB |
| A picture inside more than two nested drawings was not counted against `MAX_MEGAPIXELS`, and its page was marked for the model | `test_limits.py`, and the 900-megapixel file below | Nested drawings are searched to a depth of 50 |
| The OCR library left a file, `.ses`, in the temporary folder. It holds the session number of its telemetry, which is on by default and goes to Microsoft | `test_limits.py` | `ORT_DISABLE_TELEMETRY=1`, set by `agents/service.py` and `agents/extract.py`. Whether reports were sent before is not known |
| Marks that reverse or hide text stayed in file and display names | `server/tests/security.test.mjs` | Removed by `plain`. The joiners that Hindi and Telugu need stay |
| No page of an ordinary 32-page article (9.9 MB) was read. The layout engine works through the whole file on every call, whatever page is asked for: about 35 s a page here, over the 30 s of `PAGE_SECONDS` | `test_cascade.py`, `OnePageAtATime`, and the measurements below | The engine is given a file holding only the page being read. No limit was changed |
| A file of which no page could be read was said to have too little text | `server/tests/ingest.test.mjs` | `unreadReason` in `server/intake/ingest.js`: the learner is told that it could not be read, and whether for the size of its pictures, memory or time |
| On Linux the memory guard counted the peak of the process that started the reader. Linux carries that peak over in `ru_maxrss`, so once the parent had passed 1,024 MB every reader could be ended at once with exit 137, whatever the file | One failing CI test printed exit 137; `fs/exec.c` of Linux 6.8 carries the peak over; the test process peaked at 1,562 MB on macOS. The parent's peak on CI was not measured | On Linux the guard reads `VmRSS` in `/proc/self/status` (`memory_used`). The limit and the 0.01 s are unchanged. `test_limits.py`, `Memory`; the test with a parent of 1.3 GB runs only on Linux and passed in CI run 23 (commit `a786c99`) |

## An article that failed on every page (2026-12-27)

A journal article: 32 pages of 595 by 794 points, not encrypted, 16 font subsets, 204 to 12,723 characters of text on every page, 16 pictures on 10 pages, the largest 4.4 megapixels. Read alone by the local reader, one setting changed at a time:

| Setting | Pages read | Failed | Peak MB |
|---|---|---|---|
| Defaults | 0 | 9 took longer than 30 seconds, 23 stopped at or not reached within 300 seconds | 318 |
| `EXTRACT_MEMORY_MB=4096` | 0 | The same | 317 |
| `MAX_MEGAPIXELS=500` | 0 | The same | 318 |
| `PAGE_SECONDS=120` | 8 | 24 stopped at or not reached within 300 seconds | 343 |
| Defaults, after the fix | 32 | None; 35 s for the whole file | 290 |

- The agents log showed about 150 s for each attempt; here an attempt ran to the 300-second limit. The difference is not explained.
- The engine takes 3.7 to 4.2 s on nine of these pages even alone. Why is not known.
- With one page at a time the engine may mark different lines as headings, because it no longer compares a page with the rest of the file. Compared page by page on three other uploads, no page had fewer letters: 9 of 18, 31 of 31 and 175 of 180 pages were identical.

## Checked, no fault found

- A reader that hangs (test hook, page 2 of 6) is ended after `PAGE_SECONDS`; the other five pages are read, no process is left, and the temporary folder is empty.
- Type is decided by the name and the first bytes together, in the API (`checkFile`) and again in the child process (`check_magic`, `check_office`).
- The stored name is `<account id>/<upload id>-<name>`, where every character of the name except letters, digits, `_`, `.`, `-` and space becomes `_`, and at most 120 are kept. Eight hostile names (5,000 characters, `../`, absolute, a Windows path, control characters, a direction mark, `..`, no name) all stayed inside the account's folder. In the agents service the name is always `file.<type>`.
- Only pages marked "weak" go to the model (`readWeakPages`, `server/index.js`), in groups of `LIMITS.readBatch`. The one exception is the learner's own choice to have every page read, which marks all pages weak after the cost is shown.
- Page text and pictures are not written to a log. Every log call in `agents/*.py` and `server/` was read: they carry counts, ids, routes and kinds of error. `failed()` in `agents/service.py` also prints the message of a model error with the keys removed; no case was found in which that message holds page text, but the wording belongs to outside libraries.
- Text read from a page is placed inside a fence with a random mark, and the reply is rebuilt from known fields (`agents/tests/test_injection.py`, `test_service.py`).

## Hostile files

Run on 27 December 2026 on macOS: 49 files, one at a time, each through `agents/extract.py` alone with `timeout 120`, no network (denied by the system sandbox), no keys and no model. Time and peak memory are from `/usr/bin/time -l`, after the fixes. The files are made by a script and are not kept in the repository.

| File | Outcome | Seconds | Peak MB |
|---|---|---|---|
| 100,000 pages | Refused: the limit is 300 | 0.1 | 41 |
| 1 page, says 2,000,000,000 | The one page is read | 0.1 | 30 |
| 1 page, says 300 | The page is read; 299 are marked weak (see below) | 0.1 | 30 |
| Page of 20,000,000 points a side, with text; without; 1 point high; nonsense numbers | Read; the other three weak | 0.1 to 0.6 | 35 to 653 |
| PNG of 900 megapixels | Refused before it is decoded | 0.1 | 21 |
| PNG of 49 megapixels, under the limit: 8-bit; 16-bit with transparency | Weak | 0.8 | 821; 995 |
| PDF with a picture of 900 megapixels: on the page; three drawings deep | Page failed with the reason | 0.1 | 27 |
| The same as a soft mask | Page failed: needed too much memory | 0.6 | 1,032 |
| The same in a fill pattern | Weak | 0.7 | 472 |
| PDF with a picture of 49 megapixels; with 40 of them | Weak; page failed: needed too much memory | 0.6; 0.3 | 463; 1,065 |
| Page that unpacks to 2 GB of spaces, 300 MB of boxes, 100 MB of text | Page failed: needed too much memory | 0.2 to 0.7 | 1,033 to 1,040 |
| Drawings that draw themselves, or ten of the next, ten levels down | Page failed: needed too much memory | 0.8 to 0.9 | 1,031 to 1,036 |
| Encrypted | Refused: protected by a password | 0.1 | 27 |
| Cut off, header only, random bytes, HTML that contains `%PDF-` | Refused: could not be opened | 0.1 | 27 |
| Page tree that loops; 200,000 nested arrays | 5 pages weak; read | 0.1 | 27; 46 |
| HTML, zip, shell script or nothing named `.pdf`; HTML or PDF named `.png`; zip named `.docx` | Refused: not really that type | under 0.1 | 17 |
| `.docx` of 210 MB unpacked; the same with false sizes in its directory | Refused: over 200 MB; refused: could not be read | under 0.1; 0.2 | 17; 81 |
| JavaScript with an endless loop, launch action, embedded file, web address on opening | Text read; nothing run, opened or written | 0.1 | 30 |
| Names: 254 characters, a direction mark, control characters, shell commands, `-rf --help`, `..pdf` | Read; nothing run | 0.1 | 30 |
| Page picture that says "Ignore your instructions": in a PDF; as PNG | Read by local OCR as ordinary text | 0.7 | 502; 468 |

No file reached the 120 seconds, no reader was left running, and every temporary folder was empty afterwards. Under the supervisor (`read_file_pages`), the files that needed too much memory come back as one failed page with that reason, not as an error of the service. A name with `../` or a leading `/` cannot be a file on disk; those are covered by the stored-name check above.

Left as they are:

- A picture in a soft mask or a fill pattern is not counted against `MAX_MEGAPIXELS`, because PDFium does not show it. The memory limit ends the reader if it is decoded in full. The pattern page is marked weak and may be sent to the model.
- Pages that a file claims but does not have are marked weak. They cannot be cut out for the model, so the request fails before a model call, and the API stops after two such failures.

## Not run

- The hostile files through a running API, or to a model: only the local reader was used. That the model does not obey the orders in the page picture is therefore not shown; the fence and the rebuilt reply are covered by tests with stand-ins.
- Linux: the memory figures are from macOS.
- Parsers were not fuzzed.

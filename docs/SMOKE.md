# Five-minute live check

For the owner to run by hand. It uses the real model, so it spends calls from the day's allowance. It has not been run as part of the automated checks.

## 1. The script (about one minute; the time is UNVERIFIED)

1. In one terminal: `node scripts/dev.mjs`. Expect three addresses: agents on 8001, API on 4000, app on 5173. Restart it if it was already running, so that the current code is in use.
2. In a second terminal: `node scripts/check.mjs`. Expect each connection you use to be reported as working.
3. `node scripts/smoke_live.mjs`. Expect:

   | Line | What it means |
   |---|---|
   | `PASS  test account created` | sign-up and settings work |
   | `PASS  file uploaded` | the file was accepted and kept |
   | `PASS  ready` | the job finished; the seconds are shown |
   | `PASS  summary present` | length and number of sections |
   | `PASS  cards present` | number of cards and questions |
   | `PASS  topic tags present` | how many cards were filed under a syllabus chapter |
   | `PASS  no answer cut off at the output limit` | no answer ended because it reached its length limit |
   | `Model calls used` | normally 2 or 3 completed (the tags need one only for cards the local tagger is not sure of); more tried than completed means that Gemini refused some |
   | `PASS  test account deleted` | nothing of the account is left |

If `ready` fails, the line gives how the last attempt ended: its HTTP status or a timeout, the seconds waited and the model. `SKIP` with "not measured" on the cut-off line means that no model call completed. If `ready` fails with `paused`, the allowance is used up and the line gives the time of the reset. If an answer was cut off, the model ran out of room: note the number and raise the matching figure in `agents/schemas.py` (`CAPS`).

## 2. The screen (about four minutes)

Use a throwaway address such as `qa-you@example.com`.

| Step | What you should see |
|---|---|
| Open http://localhost:5173 and create an account | "Step 2 of 2", asking for the exam, its date and the language |
| Choose GATE, a date two months ahead and English, then Save and continue | Today, with "Nothing is due today." and a link to add material |
| Materials: choose a short text or PDF file of your own, then "Analyse 1 file" | The stages Reading, Summary, Cards, Ready in turn, then the file marked Ready with its card and question counts |
| Learn | A summary that matches your file, its sections, and a mind map when the file has headings |
| Progress, before answering anything | "No practice evidence yet." and, under "Accuracy by chapter", "No answers yet. Each answer in a study session or a mock test adds to this map." |
| Today: Begin session; answer one card | The certainty question first, then the card's answer, its source line and four ratings |
| Practice: Mock test; answer every question, getting one topic wrong | A verdict after each answer, then the marks under the GATE rule |
| Update my plan | The marks, then "Open my plan" leads to the timetable; a topic with at least three answers, mostly wrong, is listed under "Topics to work on first" |
| Settings: choose Hindi, then Telugu, then English | The menu and the page change at once; no English sentence remains apart from names, your own material and the syllabus |
| Rooms: join the same room name in a second browser with another account | Each sees the other's name and count, and a message sent by one appears for the other |
| Settings: Delete account, with the password | You are returned to the landing page, and the same address can no longer sign in |

From 21:00 until 04:00 Today shows "It is late. Stop and sleep." instead of tasks. This is intended; change the stop time in Settings to check Today later in the evening.

# Every control, and what it changes

One line for each checkbox, switch and setting. The same words stand beside the control in the app. "Proof" names the test that fails if the control stops working.

## Settings

| Control | What it changes | Proof |
|---|---|---|
| Exam | The marking, and the kinds of question and the time of a mock test. Saved with its date, by the button | `server/tests/exams.test.mjs`, `paperchoice.test.mjs`, `tests/browser/controls.py` |
| Exam date | The days that remain, the plan and the methods chosen | `server/tests/examdate.test.mjs`, `tests/browser/datepicker.py` |
| Explanations in | The language of the app, and of what is written from then on | `tests/browser/controls.py` |
| Daily goal | The line your study minutes are compared with, in Progress and at the end of the day | `server/tests/week.test.mjs`, `tests/browser/controls.py` |
| Rest day | A day that is never counted as missed. It does not change the plan | `server/tests/week.test.mjs` |
| Stop time | Nothing new is shown after this hour | `server/tests/choose.test.mjs`, `tests/browser/clock.py` |
| Start of the study day | The hour at which Today moves to the next day | `server/tests/clock.test.mjs`, `tests/browser/clock.py` |
| Focus timer (shown while its method is on) | 25 or 50 minutes in a session, one notice at the end, no sound. Off turns the method off | `tests/browser/controls.py` |
| Evening colours, Text size, Motion | The colours, the size of the words and the movement, on this device | `tests/browser/controls.py`, `theme.py`, `motion.py` |
| Syllabus, Work towards, hours a day, hours a topic, chapter ratings | What the plan is built from and the day it counts back from | `server/tests/planroutes.test.mjs`, `ratings.test.mjs`, `tests/browser/studyplan.py` |

## Methods

| Switch | What it changes | Proof |
|---|---|---|
| Red sheet, Mixed practice | Off: not in Practice, and not chosen | `server/tests/choose.test.mjs`, `tests/browser/methods.py`, `controls.py` |
| Mistake notebook | Off: mistakes are not in Practice and are not chosen. Wrong answers are still kept | `server/tests/choose.test.mjs`, `tests/browser/controls.py` |
| Spaced review | Off: a spaced review is not chosen on Today. Cards keep their dates, and due cards still come | `server/tests/choose.test.mjs` |
| Answer first | Off: recall and prediction are not chosen. Sessions ask in the same way | `server/tests/choose.test.mjs` |
| Look back, One small step | Off: not shown when the study day is complete | `tests/browser/methods.py` |
| Study meeting | On: Study room is in the menu | `tests/browser/methods.py` |
| Focus timer | On: a timer runs in each session, 25 minutes unless 50 is chosen in Settings | `tests/browser/controls.py` |

## On other pages

| Control | What it changes | Proof |
|---|---|---|
| Session: Type my answer and check it | The typed answer is sent to be checked, and the sheet waits for it. The checks left are shown | `tests/browser/cardanswers.py` |
| Materials: Read every page with the model | Every page goes to the model, after its cost is confirmed | `tests/browser/controls.py`, `server/tests/ingest.test.mjs` |
| Materials: These are handwritten notes | The model reads each page, and you check the text first | `tests/browser/controls.py`, `server/tests/handwritten.test.mjs` |
| Materials: the chapters of a long file | Only those chosen are read | `server/tests/ingest.test.mjs` |
| Ask: Search only these uploads | The answer is looked for only there | `server/tests/ask.test.mjs`, `tests/browser/ask.py` |
| Header: evening colours, and the footer's Reduce motion | The same as in Settings | `tests/browser/theme.py`, `motion.py` |

## Removed

| Control | Why |
|---|---|
| Remind me once a day, and Reminder time | Nothing sends a reminder. The two stored fields are kept for the day something does |

# Test report

The nine checks of `npm run verify`, the independent ones run at the same time, on 2026-12-24 (UTC), at commit `dddd150` with uncommitted changes. No model was called.

| Check | Result | Detail |
|---|---|---|
| server lint | pass | no errors |
| server tests | pass | 338 passed, 0 failed, 0 skipped |
| client lint | pass | no errors |
| client tests | pass | 133 passed, 0 failed, 0 skipped |
| agents tests | pass | 161 run |
| journey (stand-in agents) | pass | 40 steps passed, 0 failed |
| client build | pass | vite |
| bundle budget | pass | first script 113/125 kB, style sheet 21/24 kB, formatted text 127/140 kB, landing motion 2/100 kB |
| accessibility (axe, 2 themes) | pass | 26 of 26 screens without serious or critical findings |

9 of 9 passed. What these checks do not cover is listed in `docs/STATUS.md`.

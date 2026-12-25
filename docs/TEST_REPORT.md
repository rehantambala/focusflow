# Test report

The nine checks of `npm run verify`, the independent ones run at the same time, on 2026-12-24 (UTC), at commit `9af64a6` with uncommitted changes. No model was called.

| Check | Result | Detail |
|---|---|---|
| server lint | pass | no errors |
| server tests | pass | 328 passed, 0 failed, 0 skipped |
| client lint | pass | no errors |
| client tests | pass | 132 passed, 0 failed, 0 skipped |
| agents tests | pass | 161 run |
| journey (stand-in agents) | pass | 39 steps passed, 0 failed |
| client build | pass | vite |
| bundle budget | pass | first script 112/125 kB, style sheet 21/24 kB, formatted text 127/140 kB, landing motion 2/100 kB |
| accessibility (axe, 2 themes) | pass | 24 of 24 screens without serious or critical findings |

9 of 9 passed. What these checks do not cover is listed in `docs/STATUS.md`.

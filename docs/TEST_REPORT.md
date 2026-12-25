# Test report

Written by `npm run verify` on 2026-12-25 (UTC), at commit `7e6f920` with uncommitted changes. No model was called.

| Check | Result | Detail |
|---|---|---|
| server lint | pass | no errors |
| server tests | pass | 414 passed, 0 failed, 0 skipped |
| client lint | pass | no errors |
| client tests | pass | 139 passed, 0 failed, 0 skipped |
| agents tests | FAIL | 0 run |
| journey (stand-in agents) | pass | 43 steps passed, 0 failed |
| client build | pass | vite |
| bundle budget | pass | first script 118/125 kB, style sheet 22/24 kB, formatted text 127/140 kB, landing motion 2/100 kB |
| accessibility (axe, 2 themes) | pass | 34 of 34 screens without serious or critical findings |

8 of 9 passed. What these checks do not cover is listed in `docs/STATUS.md`.

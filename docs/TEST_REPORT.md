# Test report

Written by `npm run verify` on 2026-12-23 (UTC), at commit `036e14a` with uncommitted changes. No model was called.

| Check | Result | Detail |
|---|---|---|
| server lint | pass | no errors |
| server tests | pass | 307 passed, 0 failed, 0 skipped |
| client lint | pass | no errors |
| client tests | pass | 107 passed, 0 failed, 0 skipped |
| agents tests | pass | 161 run |
| journey (stand-in agents) | pass | 36 steps passed, 0 failed |
| client build | pass | vite |
| bundle budget | pass | first script 120/125 kB, style sheet 16/24 kB, formatted text 127/140 kB, landing motion 48/100 kB |
| accessibility (axe, 2 themes) | pass | 18 of 18 screens without serious or critical findings |

9 of 9 passed. What these checks do not cover is listed in `docs/STATUS.md`.

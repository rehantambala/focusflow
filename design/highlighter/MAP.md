# Which design goes in which file

`prototype.html` is the whole design, working. `styles.css`, `figure.js` and `app.js` are its source. Open ONE shot, the one for the screen in hand.
All numbers, names, dates, times and file names in the design are samples. Never copy one into the app.

| App file | Shots |
|---|---|
| landing/Landing.jsx, Story.jsx, landing-motion.js | Main, Scroll-1 to Scroll-5, LandingFull, Try, SignUp, SignIn, WrongPassword, ChooseExam, Phone-Main, Phone-SignIn |
| Shell.jsx | Menu |
| screens/Today.jsx | Today-first, -month, -week, -eve, -day, -done, -late, -passed, Phone-Today-* |
| screens/Length.jsx | HowLong |
| screens/Practice.jsx, Session.jsx | Session, Session-wrong, -several, -number, -card, Result, Phone-Session |
| screens/PracticeMenu.jsx | Practice |
| screens/RedSheet.jsx | RedSheet |
| screens/Test.jsx | MockTest, MockResult |
| screens/Notebook.jsx | MistakeBook, MistakeBook-open, Phone-MistakeBook |
| screens/Methods.jsx | Methods, Methods-eve, Phone-Methods |
| screens/Plan.jsx | Plan, Phone-Plan |
| screens/Progress.jsx | Progress |
| screens/Materials.jsx | Materials, Phone-Materials |
| screens/Learn.jsx | Learn, Learn-summary |
| screens/Ask.jsx | Ask, Ask-answered |
| screens/Rooms.jsx | StudyRoom |
| screens/Settings.jsx, Help.jsx, Privacy.jsx | Settings, Help, Privacy |
| ui/StateCard.jsx, ui/shellkit.jsx (Load, Failed) | every Msg-*, Phone-Msg-* |

In `app.js`: `STEPS` landing steps, `SX` message screens, `choose` method rules, `V.<name>` one screen each.
In `figure.js`: `G` and `eq` the equation, `WOMAN` the drawing, `animate` her arm and the chalk, `LEDGE`, `DR`, `SMEAR` the empty boards.

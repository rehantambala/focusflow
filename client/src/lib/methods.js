import { session } from "./api.js";
// The evidence note under each screen: a heading and what the evidence is. The wording is fixed (design/concept.html, MT) and is not to be changed or added to here.
export const METHOD = {
  today: ["Spaced review, errors first", "Reviews that are due come first, then new topics. Spreading study over days is rated high utility (Dunlosky et al., 2013)."],
  progress: ["Calibration", "Setting confidence against results shows where you are overconfident. A design choice, not a rated technique."],
  done: ["Look back, and one small step", "Reflection and one small weekly change come from Japanese practice (hansei and kaizen). The 2013 review does not rate them, so they are design choices."],
  methods: ["Where each method comes from", "Each card gives its origin and its rating from Dunlosky et al. (2013) where one exists. Where there is no rating, it says so."],
  plan: ["Distributed practice", "Each topic is spread over many days, worked backwards from the exam, instead of one block. Rated high utility (Dunlosky et al., 2013)."],
  materials: ["Questions from your own notes", "Self-testing works across many kinds of material (Dunlosky et al., 2013). Making the questions from what you actually study keeps the test relevant."],
  rooms: ["Studying together", "A shared timer for accountability. No learning effect is claimed; it is here to help you begin."],
  practice: ["Practice testing, and interleaving", "Testing yourself is rated high utility. Mixing topics in one session (interleaving) is rated moderate (Dunlosky et al., 2013)."],
  redsheet: ["Practice testing", "You try to recall before you see the answer, which is practice testing, rated high utility (Dunlosky et al., 2013). The red sheet is the Japanese form of it."],
  question: ["Practice testing with feedback", "You commit to an answer before the explanation appears. Self-testing is rated high utility (Dunlosky et al., 2013)."],
  result: ["Certainty-based marking", "Stating how sure you are makes a guess visible and rewards honest confidence. A design choice: the 2013 review does not rate it, so treat it as a feature, not a proven effect."],
  notebook: ["Error log, and why you were wrong", "Asking why an answer was wrong is close to self-explanation, rated moderate (Dunlosky et al., 2013). The Japanese mistake notebook as a whole has not been rated."],
};
// Which methods are on. Until the learner chooses, the server's defaults hold (server/study/week.js).
const START = { redSheet: true, notebook: true, lookBack: true, smallStep: true, studyMeeting: false, spacedReview: true, answerFirst: true, mixedPractice: true, focusTimer: false };
export const methodsOf = user => ({ ...START, ...user?.preferences?.methods });
export const isOn = id => methodsOf(session.user())[id];

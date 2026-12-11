// How a learner's rating becomes an FSRS rating. The app stores the rating as a number from 0 to 3 so that reviews already stored stay valid:
// 0 Again, 1 Hard, 2 Good, 3 Easy. Hard was not accepted before; the other three keep their numbers.
import { Rating } from "ts-fsrs";

export const RATING_OF = { 0: Rating.Again, 1: Rating.Hard, 2: Rating.Good, 3: Rating.Easy };
export const validGrade = g => Number.isInteger(g) && g in RATING_OF;

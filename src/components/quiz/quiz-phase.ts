/** Where the quiz panel is. One value shared by the saved questions (quiz/use-question-bank) and the quiz being taken (quiz/use-quiz-run). */
export type Phase = "loading" | "loadfailed" | "home" | "writing" | "starting" | "answering" | "grading" | "revealing" | "selfcheck" | "saving" | "done";

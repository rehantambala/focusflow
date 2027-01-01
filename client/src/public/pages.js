// The words of the public pages, as data. Public.jsx draws them, and docs/CLAIMS.md names the code behind each statement.
// A section: [id, heading, ...blocks]. A block is a paragraph, a list (an array), or { show } for a part that is drawn from data.
// {name}, {email}, {server}, {files}, {database} and the regions come from lib/owner.js; {privacy}, {terms}, {settings} and {file} are links.
import { NOTICE } from "../../../shared/notice.js"; import { HOSTS } from "../lib/owner.js";

const COUNTS = "The English text of this page is the one that counts. The Hindi and Telugu texts are translations.";
const region = (host, words) => (host.region ? [words] : []); // a region that is not chosen yet is not mentioned
export const PAGES = {
  privacy: { title: "Privacy", note: "What FocusFlow keeps about you, and who receives it.", updated: NOTICE, counts: COUNTS, sections: [
    ["short", "In short", [
      "FocusFlow keeps your email address, your notes, and your answers to the questions made from them.",
      "Your notes are sent to Google’s Gemini, which writes the cards and questions.",
      "Your files are kept in {files}, and your other data in {database}.",
      "FocusFlow uses no advertising and no analytics service.",
      "You can download your data, or delete your account, in Settings.",
      "FocusFlow is for people who are 18 or over."]],
    ["kept", "What is kept, and why", [
      "To sign you in: your email address and a one-way hash of your password. If you use Google, your name and the number by which Google knows your account.",
      "That you accepted the Terms and the Privacy notice: the version and the time.",
      "To make your study material: the files, text and video addresses you add, the text read from them, and the summaries, cards and questions made from them.",
      "To plan your days: your exam and its date, your language and time zone, your plan, how you rate your chapters, and your study preferences.",
      "To mark your work and show what is weak: your answers and how sure you were, your scores and study times, your mistake book and its notes, the questions you report, and what you choose or write when you look back on a day.",
      "To keep to the daily limit: a record of each request to the model, and a count kept under a code made from your email address.",
      "To slow down attacks: your network address, and the email address typed at sign-in, beside a count of recent attempts."]],
    ["who", "Who receives it", [
      "Google’s Gemini receives the text or the page images of your notes, and writes the summaries, cards and questions from them.",
      "Gemini also receives a question you ask your notes, with the passages found; a typed answer you ask to have checked, with its card; and your weak topics and next seven days, after a mock test or when you ask the Analyst and the Planner.",
      "YouTube is asked by our server for the captions when you add a video address.",
      "Google sign-in, where it is offered, loads a button from Google on the first page. Google then sees your network address. If you use the button, Google learns that you signed in.",
      "{server} holds the app and the search index of your notes. {files} holds your files. {database} holds the rest."],
      "FocusFlow does not add your name or your email address to what it sends to Gemini. Your notes are sent as they are, with any names in them.",
      "What Google does with what it receives is set by Google’s own terms. This notice makes no promise about that."],
    ["where", "Where it is kept", "The app and the search index of your notes are on one virtual machine on {server}. Your uploaded files are in {files}. The database is {database}.",
      ...region(HOSTS.server, "The virtual machine is in this region: {serverRegion}."), ...region(HOSTS.files, "Your uploaded files are in this region: {filesRegion}."), ...region(HOSTS.database, "The database is in this region: {databaseRegion}.")],
    ["long", "How long it is kept", [
      "Your account and your work are kept until you delete them. An unused account is not deleted by itself.",
      "When you delete an upload, its file, its text, its cards and your answers to it are removed.",
      "The record of each request to the model is removed after 90 days. So is the record of each check of a typed answer; the answer itself stays with your other answers.",
      "The count for the daily limit is removed 48 hours after it began, even if you delete your account before that.",
      "A count of recent attempts is removed after about an hour.",
      "If a backup was made before you deleted your account, your data stays in that copy until the copy is removed."]],
    ["rooms", "Study rooms", "Others in a room see your name, how many items you have finished and any message you send there. Messages are not stored."],
    ["cookies", "Cookies and browser storage", [
      "One cookie keeps you signed in. It lasts seven days and is renewed while you use FocusFlow. It ends at the latest 30 days after you signed in.",
      "Your browser also keeps your profile, your display settings, and a session or test that you have not finished. Deleting your account in a browser clears them there.",
      "Google may set cookies of its own for its sign-in button."]],
    ["choices", "Download or delete everything", [
      "“Download my data” in Settings gives you one file with your account, your materials, the text read from them, and your answers. It lists your original files but does not hold them.",
      "“Delete account” in Settings removes your files, your materials, your cards, your answers and your account. It asks for your password, or for a recent sign-in with Google."],
      "For a copy of an original file, or to correct something, write to {email}."],
    ["age", "Age", "FocusFlow is for people who are 18 or over."],
    ["contact", "Contact", "FocusFlow is run by {name}. Write to {email} about anything in this notice."],
    ["changes", "Changes to this notice", "The date at the top changes whenever this notice does. FocusFlow sends no email, so a change is shown only here."]] },
  security: { title: "Security", note: "How your account and your files are protected, and what is still missing.", updated: "2027-01-01", sections: [
    ["passwords", "Passwords", [
      "Only a one-way hash of your password is kept, made with bcrypt. Nobody can read the password back from it.",
      "A password must have at least eight characters, and very common passwords are refused.",
      "After eight wrong attempts on one account from one address, sign-in from there is held back for up to 15 minutes."]],
    ["sessions", "Signing in and out", [
      "Your sign-in is kept in a cookie that scripts on a page cannot read.",
      "Signing out ends your sign-in on every device.",
      "However often you use FocusFlow, a sign-in ends after 30 days.",
      "A change to your account is refused when the request comes from another website."]],
    ["uploads", "Uploads", [
      "A file is checked by its contents and not only by its name. It can be at most 50 MB and 300 pages.",
      "A file is read in a process of its own, with a limit on its time and its memory."]],
    ["files", "Private files", [
      "Your files have no public address.",
      "Each request for a file, a card or an answer is checked against the account that is signed in."]],
    ["limits", "Limits", "There are limits on sign-ins, new accounts, uploads, requests to the model, and messages in study rooms. They slow down anyone who misuses FocusFlow."],
    ["missing", "What FocusFlow does not have yet", [
      "A way to reset a forgotten password.",
      "A second step at sign-in, such as a code on your telephone.",
      "A check that the email address of an account with a password is yours.",
      "A virus scan of uploaded files.",
      "Encryption of your notes by FocusFlow itself. The person who runs the server can read what is stored there."]],
    ["report", "How to report a fault", "Write to {email}. Say what you did, what happened, and when.",
      "Please use only your own account and your own data, and give us time to mend the fault before you tell others.", "The same address is in {file}, where security tools look for it."]] },
  terms: { title: "Terms", note: "The rules for using FocusFlow.", updated: NOTICE, counts: COUNTS, sections: [
    ["who", "Who may use FocusFlow", "You may use FocusFlow if you are 18 or over."],
    ["account", "Your account", "Use an email address of your own, and keep your password to yourself. You are responsible for what is done with your account."],
    ["yours", "Your material stays yours", "What you upload stays yours, and so do your answers and your notes.",
      "You allow FocusFlow to keep your material, and to send it to the services named in the notice on {privacy}, only to do its work for you: to read it, to make summaries, cards and questions from it, and to answer what you ask."],
    ["upload", "What you may upload", "Upload only what you wrote yourself, or what you are allowed to copy and use in this way.", "Do not upload private information about another person without that person’s permission."],
    ["fair", "Fair use and daily limits", "There is a daily limit on requests to the model, and there are limits on uploads. They keep FocusFlow usable for everyone.", "Do not try to get round a limit, to reach another person’s data, or to stop FocusFlow from working."],
    ["wrong", "Answers can be wrong", "Summaries, cards, questions and answers are written by a language model. They can be wrong. Check them against your own notes and your textbooks.", "If a question is wrong, report it. It is then left out of your practice."],
    ["marks", "No promise of marks", "FocusFlow helps you to study. It does not promise any mark, rank or result, and it does not promise to be available at all times."],
    ["ending", "Ending an account", "You can delete your account in Settings at any time."],
    ["changes", "Changes to these terms", "The date at the top changes whenever these terms do. If you do not accept a change, stop using FocusFlow and delete your account."],
    ["contact", "Contact", "FocusFlow is run by {name}. Write to {email} about anything in these terms."]] },
  about: { title: "About", note: "A study coach that works from your own notes.", updated: "2027-01-02", sections: [
    ["problem", "The problem", { show: "problem" }],
    ["who", "Who made it", "FocusFlow was made by {name}, who also runs it."],
    ["how", "What it does", "From a page of notes to a plan for each day, in ten steps.", { show: "steps" }],
    ["not", "What FocusFlow does not do", [
      "It does not replace your teachers or your textbooks.",
      "It does not promise you marks.",
      "It does not let a model choose your next question. Fixed rules in the app do that.",
      "It does not let a model change your plan unchecked. A model may put your weak topics in an order for seven days. The app checks that order, and keeps your daily minutes, your free days and your exam date.",
      "It does not rank you against other people.",
      "It does not send you email.",
      "It does not show you advertising."]],
    ["contact", "Contact", "Write to {email}."]] },
  help: { title: "Help", note: "Answers to common questions.", updated: "2027-01-02", sections: [
    ["made", "How questions are made and chosen", { show: "made" }],
    ["plan", "Who decides your plan", "The app makes your plan by fixed rules, from your exam date, your topics and your answers. If a day is missed, the plan is made again from today.",
      "After a mock test that shows a weak topic, or when you ask on the Plan page, a model is asked twice. As the Analyst it names up to five weak topics. As the Planner it puts them in an order for the next seven days.",
      "The app checks that order before it is used. Your daily minutes, free days, finished days, own changes and exam date stay as they are. If the order cannot be used, the plan made by the app stands.",
      "Plan, and the result of a mock test, show who decided what."],
    ["exams", "The exams", "The exam you choose sets the marking, the kinds of question, and the time of a mock test.", { show: "exams" }],
    ["marks", "How marks work", "In practice you say how sure you are before you see the answer. Being sure earns more when you are right, and costs more when you are wrong.", { show: "marks" },
      "A mock test is marked by the rules of your exam. Where your exam has no fixed pattern, the marks above are used."],
    ["limit", "The daily limit", "Each account has a number of requests to the model for each day. Reading some pages, writing questions, checking a typed answer, asking your notes, and the Analyst and the Planner all use them.",
      "Materials shows how many are left. When none is left, a new file waits, and is read after the limit resets. You can go on practising with the cards and questions you have."],
    ["wrong", "A question is wrong", "Report a question from its result or from your mistake book. It is then left out of your sessions, mock tests and mistake book. You can undo this at the foot of the mistake book."],
    ["file", "A file fails", "Materials shows the reason beside the file. Where “Try again” is shown, it reads the file again.",
      "A file can be at most 50 MB and 300 pages. A damaged file, or one protected by a password, cannot be read.", "A video without captions cannot be read. Paste your own notes on it instead."],
    ["password", "I have forgotten my password", "FocusFlow cannot reset a password yet. Only a one-way hash of it is kept, so nobody can tell you what it was.",
      "If you are still signed in on a device, you can download your data there, in Settings. Otherwise you can begin again with another email address.", "If you sign in with Google, you have no FocusFlow password to forget."],
    ["delete", "Deleting your account", "Choose “Delete account” in Settings. Everything you have added and every result is removed and cannot be restored. Download your data first if you want to keep it.",
      "{privacy} says what stays for a short time afterwards."],
    ["contact", "Contact", "Write to {email}. Say what you did and what you saw."]] },
};

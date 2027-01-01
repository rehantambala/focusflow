// The words of the public pages, as data. Public.jsx draws them, and docs/CLAIMS.md names the code behind each statement.
// A section: [id, heading, ...blocks]. A block is a paragraph, a list (an array), or { show } for a part that is drawn from data.
// {name}, {email}, {server}, {database} and the regions come from lib/owner.js; {privacy}, {terms}, {settings} and {file} are links.
import { NOTICE } from "../../../shared/notice.js"; import { HOSTS } from "../lib/owner.js";

const COUNTS = "The English text of this page is the one that counts. The Hindi and Telugu texts are translations.";
const region = (host, words) => (host.region ? [words] : []); // a region that is not chosen yet is not mentioned
export const PAGES = {
  privacy: { title: "Privacy", note: "What FocusFlow keeps about you, and who receives it.", updated: NOTICE, counts: COUNTS, sections: [
    ["short", "In short", [
      "FocusFlow keeps your email address, your notes, and your answers to the questions made from them.",
      "Your notes are sent to Google’s Gemini, which writes the cards and questions.",
      "Your files are kept on {server}, and the rest in {database}.",
      "FocusFlow uses no advertising and no analytics service.",
      "You can download your data, or delete your account, in Settings.",
      "FocusFlow is for people who are 18 or over."]],
    ["kept", "What is kept, and why", [
      "To sign you in: your email address and a one-way hash of your password. If you use Google, your name and the number by which Google knows your account.",
      "To make your study material: the files, text and video addresses you add, the text read from them, and the summaries, cards and questions made from them.",
      "To plan your days: your exam and its date, your language and time zone, your plan, how you rate your chapters, and your study preferences.",
      "To mark your work and show what is weak: your answers and how sure you were, your scores and study times, your mistake book and its notes, the questions you report, and what you choose or write when you look back on a day.",
      "To keep to the daily limit: a record of each request to the model, and a count kept under a code made from your email address.",
      "To slow down attacks: your network address, and the email address typed at sign-in, beside a count of recent attempts."]],
    ["who", "Who receives it", [
      "Google’s Gemini receives the text or the page images of your notes, and writes the summaries, cards and questions from them.",
      "Gemini also receives a question you ask your notes, with the passages found; a typed answer you ask to have checked, with its card; and your weak topics and next seven days, when you ask for your plan to be explained.",
      "YouTube is asked by our server for the captions when you add a video address.",
      "Google sign-in, where it is offered, loads a button from Google on the first page. Google then sees your network address. If you use the button, Google learns that you signed in.",
      "{server} holds the app and your files. {database} holds the rest."],
      "FocusFlow does not add your name or your email address to what it sends to Gemini. Your notes are sent as they are, with any names in them.",
      "What Google does with what it receives is set by Google’s own terms. This notice makes no promise about that."],
    ["where", "Where it is kept", "The app, your uploaded files and the search index of your notes are on one virtual machine on {server}. The database is {database}.",
      ...region(HOSTS.server, "The virtual machine is in this region: {serverRegion}."), ...region(HOSTS.database, "The database is in this region: {databaseRegion}.")],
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
};

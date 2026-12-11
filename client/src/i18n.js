// Interface text for the shared controls, in English, Hindi and Telugu. Keys are the English wording.
// The Hindi and Telugu wording has not been reviewed by a native speaker; see docs/STATUS.md.
import { session } from "./api.js";
const D = {
  Hindi: { Today: "आज", Learn: "सीखें", Practice: "अभ्यास", Plan: "योजना", Materials: "सामग्री", Progress: "प्रगति", Menu: "मेनू", Settings: "सेटिंग", Help: "सहायता", Rooms: "कक्ष",
    Guessing: "अनुमान", "Fairly sure": "काफ़ी हद तक निश्चित", Certain: "निश्चित", "How sure are you?": "आप कितने निश्चित हैं?", Correct: "सही", Incorrect: "ग़लत",
    "Correct answer": "सही उत्तर", "Your answer": "आपका उत्तर", "Choose your answer": "अपना उत्तर चुनें", "Next question": "अगला प्रश्न", Answer: "उत्तर",
    "Try again": "फिर कोशिश करें", "Begin session": "सत्र शुरू करें", "Update my plan": "मेरी योजना अद्यतन करें", "Sign out": "साइन आउट", marks: "अंक", Problem: "समस्या",
    "Save and exit test": "सहेजें और परीक्षण से बाहर निकलें", "Save and exit session": "सहेजें और सत्र से बाहर निकलें", "Save and continue": "सहेजें और आगे बढ़ें", "Show answer": "उत्तर दिखाएँ",
    "Why today": "आज क्यों", Complete: "पूरा", Defer: "टालें", Shorten: "छोटा करें", Skip: "छोड़ें", "Sign in": "साइन इन", "Create account": "खाता बनाएँ" },
  Telugu: { Today: "ఈ రోజు", Learn: "నేర్చుకోండి", Practice: "అభ్యాసం", Plan: "ప్రణాళిక", Materials: "సామగ్రి", Progress: "పురోగతి", Menu: "మెనూ", Settings: "సెట్టింగ్‌లు", Help: "సహాయం", Rooms: "గదులు",
    Guessing: "ఊహ", "Fairly sure": "కొంత నిశ్చయం", Certain: "ఖచ్చితం", "How sure are you?": "మీకు ఎంత నమ్మకం ఉంది?", Correct: "సరైనది", Incorrect: "తప్పు",
    "Correct answer": "సరైన సమాధానం", "Your answer": "మీ సమాధానం", "Choose your answer": "మీ సమాధానాన్ని ఎంచుకోండి", "Next question": "తదుపరి ప్రశ్న", Answer: "సమాధానం",
    "Try again": "మళ్లీ ప్రయత్నించండి", "Begin session": "సెషన్ ప్రారంభించండి", "Update my plan": "నా ప్రణాళికను నవీకరించండి", "Sign out": "సైన్ అవుట్", marks: "మార్కులు", Problem: "సమస్య",
    "Save and exit test": "సేవ్ చేసి పరీక్ష నుండి నిష్క్రమించండి", "Save and exit session": "సేవ్ చేసి సెషన్ నుండి నిష్క్రమించండి", "Save and continue": "సేవ్ చేసి కొనసాగించండి", "Show answer": "సమాధానం చూపించు",
    "Why today": "ఈ రోజు ఎందుకు", Complete: "పూర్తి", Defer: "వాయిదా", Shorten: "తగ్గించు", Skip: "దాటవేయి", "Sign in": "సైన్ ఇన్", "Create account": "ఖాతా సృష్టించండి" },
};
export const t = key => D[session.user()?.language]?.[key] || key;

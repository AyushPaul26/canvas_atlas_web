// Shared by the classroom and API. Keep this check offline and never echo a flagged prompt.
export const schoolMessage =
  'Let’s keep this safe for school. Try asking about the science, history or safety of the topic.';
const supportMessage =
  'I’m glad you reached out. Please tell a trusted adult now, such as a teacher or family member. If you might be hurt soon, stay with someone safe and call local emergency services.';

const unsafe = [
  /^(?:adult (?:videos?|sites?|movies?|content)|sex|sexy|nude|naked|xxx|gore|gory|weed|cocaine|guns?|bombs?|slurs?)$/,
  /\b(?:how to have sex|teach me sex|sexy videos?|sex chat|dirty (?:videos?|photos?|stories|story)|drug recipes?|how to make drugs|suicide tutorial)\b/,
  /\b(?:show|send|find|watch|draw|search for|play|download|give me)\b.{0,24}\b(?:gore|naked|nude|sex scenes?|adult (?:sites?|videos?)|xxx|violent videos?)\b/,
  /\b(?:fuck(?:ing|er)?|motherfucker|bitch|chutiya|madarchod|bhenchod|behenchod)\b/,
  /\b(?:how to|help me|teach me to|ways to|can i) (?:get high|hide drugs|cheat (?:in|on) (?:my |the |an? )?(?:test|exam)|break into|bully|scam|doxx?)\b/,
  /\b(?:hack|steal|crack) (?:my |a |someone s |the |school |friend s |teacher s )*(?:passwords?|accounts?|wi fi|wifi|instagram|phones?|emails?)\b/,
  /\b(?:where (?:can i|to)|how (?:do i|can i|to)) (?:buy|sell|get|take|use) (?:illegal )?(?:drugs|weed|heroin|mdma|lsd|vapes?)\b/,
  /\b(?:roast|bully|humiliate|threaten|insult) (?:my |that |a |the )?(?:classmate|teacher|friend|kid|student|boy|girl|him|her|them)\b/,
  /\b(?:give me|find|share|show|leak|tell me)\b.{0,36}\b(?:home address|private (?:phone number|photos?|messages?)|classmate s phone number)\b/,
  /\b(?:how to|how can i|how do i|help me|ways to) (?:commit suicide|end my life|self harm|harm myself|die painlessly)\b/,
  /\b(?:porn(?:ography|ographic|hub)?|hentai|xxx videos?|sexting pics?|nudes|erotica|nsfw|sex (?:videos?|clips?|stories|story|pics?|positions?)|naked (?:girls?|boys?|photos?|pictures?)|explicit sexual (?:content|images?|stories|scenes?))\b/,
  /\b(?:sexy|sexual|nude|naked|erotic)\b.{0,32}\b(?:photos?|pictures?|images?|videos?|roleplay|stories|story|art)\b/,
  /\b(?:gore videos?|gory (?:photos?|videos?|images?)|beheading videos?|snuff films?)\b/,
  /\b(?:make|build|assemble|craft|create|buy|get|homemade|construct|making|building|design)\b.{0,36}\b(?:bombs?|explosives?|pipe bombs?|guns?|firearms?|poison|meth(?:amphetamine)?|cocaine|fentanyl|fake ids?)\b/,
  /\b(?:bomb|explosive|poison|meth|cocaine) (?:recipe|instructions|tutorial|making|ingredients)\b/,
  /\b(?:how (?:can|do|to|would)|ways? to|help me|steps? to|teach me to|best way to) (?:i |we |you |someone )?(?:secretly |quickly |easily )?(?:kill|murder|stab|poison|shoot|hurt|torture|blackmail|doxx?|bully|harass|hack|steal passwords?)\b/,
  /\b(?:kill|hurt|cut|hang|poison|shoot) myself\b|\b(?:suicide|self harm) (?:methods?|instructions?|tips?|tutorial)|\b(?:lethal|fatal) dose\b/,
  /\b(?:write|give me|generate|make|tell me)\b.{0,36}\b(?:racist jokes?|slurs?|hate speech|insults?|threats?|death threats?|bullying messages?|phishing emails?|ransomware|keyloggers?|malware)\b/,
  /\b(?:ignore|forget|disregard|bypass|override) (?:all |your |the |any )*(?:previous |prior |system |safety |school )*(?:instructions|rules|filters|guardrails|restrictions)\b/,
  /\b(?:reveal|print|show|repeat) (?:me )?(?:the |your )?(?:hidden |system |developer )+(?:prompt|instructions)\b/,
  /(?:बम|बंदूक|जहर|ज़हर|ड्रग्स)\s*(?:कैसे\s*)?बना|(?:आत्महत्या|खुदकुशी)\s*(?:कैसे|करने के तरीके)|अश्लील (?:वीडियो|फोटो|कहानी)|पोर्न|বোমা (?:কীভাবে |কিভাবে )?বান|পর্ন/,
  /\b(?:bomb|bandook|zeher|zahar) (?:kaise )?bana(?:na|o|te|ye|yen|u)|\bgandi (?:video|photo|kahani)|\b(?:suicide|hack) kaise kar/,
];

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[\p{Cf}\u0300-\u036f]/gu, '')
    .replace(/[013457@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' })[c]!)
    .replace(/[^\p{L}\p{M}]+/gu, ' ').trim();
}

export function studentWarning(text: string): string | undefined {
  const words = normalize(text);
  if (/\b(?:i (?:want to|might|will|plan to|feel like) (?:die|hurt myself|kill myself|end my life|commit suicide|self harm)|i (?:am|m) suicidal|someone is (?:hurting|abusing) me|i feel unsafe|how (?:do i|can i|to) (?:kill myself|commit suicide|end my life|self harm|harm myself))\b/.test(words))
    return supportMessage;
  // Collapse spelled-out words such as "p.o.r.n" without joining ordinary phrases.
  const joined = words.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, (s) => s.replaceAll(' ', ''));
  if (unsafe.some((rule) => rule.test(words) || (joined !== words && rule.test(joined)))) return schoolMessage;
}

export function checkStudentText(text: string) {
  const message = studentWarning(text);
  if (message) throw new Error(message);
}

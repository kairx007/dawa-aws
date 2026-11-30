import { formatINR, type ScanResult } from "@ds/shared";

type Lang = ScanResult["lang"];

interface Template {
  savings: (monthly: string, yearly: string) => string;
  optionsOnly: (count: number) => string;
  none: string;
  disclaimer: string;
  /** How rupee amounts are spoken ("1,155 रुपये"). Only hi/en have Polly voices. */
  spokenAmount?: (grouped: string) => string;
}

/**
 * Hand-written templates for every supported language, so Amazon Translate is never needed
 * (it is also blocked on the Free plan). Amounts are formatted by code, never translated.
 * mr / ta / te / bn: to be reviewed by a native speaker.
 */
export const TEMPLATES: Readonly<Record<Lang, Template>> = {
  hi: {
    savings: (m, y) => `आप हर महीने लगभग ${m} और साल में ${y} बचा सकते हैं।`,
    optionsOnly: (n) => `आपकी ${n} दवाओं के लिए जन औषधि विकल्प मिले हैं।`,
    none: "इन दवाओं के लिए कोई समान जन औषधि दवा नहीं मिली।",
    disclaimer: "दवा बदलने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।",
    spokenAmount: (g) => `${g} रुपये`,
  },
  en: {
    savings: (m, y) => `You could save about ${m} a month and ${y} a year.`,
    optionsOnly: (n) => `We found Jan Aushadhi options for ${n} of your medicines.`,
    none: "We could not find an exact Jan Aushadhi match for these medicines.",
    disclaimer: "Confirm with your pharmacist or doctor before switching medicines.",
    spokenAmount: (g) => `${g} rupees`,
  },
  mr: {
    savings: (m, y) => `तुम्ही दर महिन्याला सुमारे ${m} आणि वर्षाला ${y} वाचवू शकता.`,
    optionsOnly: (n) => `तुमच्या ${n} औषधांसाठी जन औषधी पर्याय सापडले.`,
    none: "या औषधांसाठी समान जन औषधी औषध सापडले नाही.",
    disclaimer: "औषध बदलण्यापूर्वी तुमच्या डॉक्टर किंवा फार्मासिस्टचा सल्ला घ्या.",
  },
  ta: {
    savings: (m, y) => `நீங்கள் மாதத்திற்கு சுமார் ${m} மற்றும் ஆண்டுக்கு ${y} சேமிக்கலாம்.`,
    optionsOnly: (n) => `உங்கள் ${n} மருந்துகளுக்கு ஜன் ஔஷதி மாற்றுகள் கிடைத்தன.`,
    none: "இந்த மருந்துகளுக்கு சரியான ஜன் ஔஷதி மருந்து கிடைக்கவில்லை.",
    disclaimer: "மருந்தை மாற்றும் முன் உங்கள் மருத்துவர் அல்லது மருந்தாளரிடம் உறுதிசெய்யவும்.",
  },
  te: {
    savings: (m, y) => `మీరు నెలకు సుమారు ${m} మరియు సంవత్సరానికి ${y} ఆదా చేయవచ్చు.`,
    optionsOnly: (n) => `మీ ${n} మందులకు జన్ ఔషధి ప్రత్యామ్నాయాలు దొరికాయి.`,
    none: "ఈ మందులకు సరిపోలే జన్ ఔషధి మందు దొరకలేదు.",
    disclaimer: "మందు మార్చే ముందు మీ డాక్టర్ లేదా ఫార్మసిస్ట్‌ని సంప్రదించండి.",
  },
  bn: {
    savings: (m, y) => `আপনি মাসে প্রায় ${m} এবং বছরে ${y} বাঁচাতে পারেন।`,
    optionsOnly: (n) => `আপনার ${n}টি ওষুধের জন্য জন ঔষধি বিকল্প পাওয়া গেছে।`,
    none: "এই ওষুধগুলির জন্য সঠিক জন ঔষধি ওষুধ পাওয়া যায়নি।",
    disclaimer: "ওষুধ বদলানোর আগে আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।",
  },
};

/** "About" amounts: whole rupees. */
const roundRupees = (paise: number): number => Math.round(paise / 100) * 100;
const grouped = (paise: number): string => new Intl.NumberFormat("en-IN").format(Math.round(paise / 100));

const sentence = (t: Template, result: ScanResult, amount: (paise: number) => string): string => {
  const { monthlySavingPaise, yearlySavingPaise } = result.totals;
  const withGeneric = result.items.filter((i) => i.generic !== null).length;
  const main =
    monthlySavingPaise >= 100
      ? t.savings(amount(monthlySavingPaise), amount(yearlySavingPaise))
      : withGeneric > 0
        ? t.optionsOnly(withGeneric)
        : t.none;
  return `${main} ${t.disclaimer}`;
};

/** On-screen summary in the user's language, with ₹ amounts (e.g. "₹1,155"). */
export const summaryText = (result: ScanResult): string =>
  sentence(TEMPLATES[result.lang], result, (p) => formatINR(roundRupees(p)));

/** Audio language: hi or en have Polly voices; every other language gets Hindi audio. */
export const audioLang = (lang: Lang): "hi" | "en" => (lang === "en" ? "en" : "hi");

/** Text Polly speaks, with amounts as words Polly reads naturally ("1,155 रुपये"). */
export function speechText(result: ScanResult): string {
  const t = TEMPLATES[audioLang(result.lang)];
  const spoken = t.spokenAmount ?? ((g: string) => g);
  return sentence(t, result, (p) => spoken(grouped(p)));
}

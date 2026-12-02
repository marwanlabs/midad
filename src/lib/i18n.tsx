"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type UiLang = "en" | "ar";

const LANG_KEY = "maktaba-ui-lang";

const TRANSLATIONS: Record<UiLang, Record<string, string>> = {
  en: {
    appName: "Midad",
    library: "Library",
    review: "Review",
    reviewShort: "Review",
    vocabulary: "Vocabulary",
    vocabShort: "Vocab",
    search: "Search",
    searchLibrary: "Search Library",
    dictionaries: "Dictionaries",
    dictsShort: "Dicts",
    export: "Export",
    settings: "Settings",
    myLibrary: "My Library",
    uploadEpub: "Upload EPUB",
    booksReady: "books ready for offline reading",
    bookReady: "book ready for offline reading",
    emptyShelf: "Your shelf is empty",
    emptyShelfDesc:
      "Upload your first DRM-free Arabic or English EPUB to start reading, highlighting, and building your vocabulary.",
    appearanceTypography: "Appearance & Typography",
    settingsSavedAuto: "All settings are saved automatically across refreshes.",
    readingTheme: "Reading Theme",
    fontSize: "Font Size",
    googleFont: "Google Font",
    lineSpacing: "Line Spacing",
    wordSpacing: "Word Spacing",
    charSpacing: "Character Spacing",
    pageMargins: "Page Margins",
    resetDefault: "Reset to Default",
    contentsHighlights: "Contents & Highlights",
    chapters: "Chapters",
    highlights: "Highlights",
    searchInBook: "Search Inside Book",
    offlineDict: "Offline Dictionary",
    onlineTranslation: "Translation (Google Translate)",
    autoSaved: "Auto-saved",
    removeAutoSaved: "Click to remove from Vocabulary",
    saveToVocab: "Save to Vocabulary Builder",
    alsoSaveManual: "Also Save as Manual Entry",
    highlightColor: "Highlight Color",
    saveHighlight: "Save Highlight",
    downloadDicts: "Download Dictionaries",
    interfaceLanguage: "Interface Language",
    appTheme: "App Theme",
    autoSaveVocab: "Auto-Save Looked-Up Words",
    autoSaveLangs: "Auto-Save Languages",
    allLanguages: "All Languages",
    arabicOnly: "Arabic Only",
    englishOnly: "English Only",
    dictStorage: "Dictionary Storage",
    uploadDict: "Upload Custom Dictionary",
  },
  ar: {
    appName: "مداد",
    library: "المكتبة",
    review: "المراجعة",
    reviewShort: "مراجعة",
    vocabulary: "المفردات",
    vocabShort: "المفردات",
    search: "بحث",
    searchLibrary: "بحث في المكتبة",
    dictionaries: "المعاجم",
    dictsShort: "المعاجم",
    export: "تصدير",
    settings: "الإعدادات",
    myLibrary: "مكتبتي",
    uploadEpub: "رفع كتاب EPUB",
    booksReady: "كتب جاهزة للقراءة بدون إنترنت",
    bookReady: "كتاب جاهز للقراءة بدون إنترنت",
    emptyShelf: "المكتبة فارغة حالياً",
    emptyShelfDesc:
      "ارفع أول كتاب EPUB عربي أو إنجليزي لتبدأ القراءة والتظليل وبناء قائمة مفرداتك.",
    appearanceTypography: "المظهر والخطوط",
    settingsSavedAuto: "يتم حفظ جميع الإعدادات تلقائياً عند تحديث الصفحة.",
    readingTheme: "ثيم القراءة",
    fontSize: "حجم الخط",
    googleFont: "خط Google",
    lineSpacing: "تباعد الأسطر",
    wordSpacing: "تباعد الكلمات",
    charSpacing: "تباعد الأحرف",
    pageMargins: "هوامش الصفحة",
    resetDefault: "إعادة للافتراضي",
    contentsHighlights: "الفهرس والتظليلات",
    chapters: "الفصول",
    highlights: "التظليلات",
    searchInBook: "بحث داخل الكتاب",
    offlineDict: "المعجم",
    onlineTranslation: "الترجمة الفورية (Google Translate)",
    autoSaved: "حُفظ تلقائياً",
    removeAutoSaved: "اضغط لإزالته من المفردات",
    saveToVocab: "حفظ في قائمة المفردات",
    alsoSaveManual: "حفظ أيضاً كإدخال يدوي",
    highlightColor: "لون التظليل",
    saveHighlight: "حفظ التظليل",
    downloadDicts: "تحميل المعاجم",
    interfaceLanguage: "لغة الواجهة",
    appTheme: "مظهر التطبيق",
    autoSaveVocab: "حفظ الكلمات المحددة تلقائياً",
    autoSaveLangs: "لغات الحفظ التلقائي",
    allLanguages: "جميع اللغات",
    arabicOnly: "العربية فقط",
    englishOnly: "الإنجليزية فقط",
    dictStorage: "مكان تخزين المعاجم",
    uploadDict: "رفع معجم مخصص",
  },
};

interface I18nContextValue {
  lang: UiLang;
  dir: "ltr" | "rtl";
  setLang: (lang: UiLang) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  dir: "ltr",
  setLang: () => {},
  t: (k) => TRANSLATIONS.en[k] || k,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<UiLang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as UiLang | null;
      if (saved === "ar" || saved === "en") {
        setLangState(saved);
        document.documentElement.lang = saved;
        document.documentElement.dir = saved === "ar" ? "rtl" : "ltr";
      }
    } catch {
      // ignore
    }
  }, []);

  function setLang(next: UiLang) {
    setLangState(next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }

  function t(key: string): string {
    return TRANSLATIONS[lang][key] || TRANSLATIONS.en[key] || key;
  }

  return (
    <I18nContext.Provider
      value={{ lang, dir: lang === "ar" ? "rtl" : "ltr", setLang, t }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

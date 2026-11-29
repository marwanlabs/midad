import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { ensureDir, getDictionaryStorageDir } from "@/lib/storage";

interface CatalogPack {
  id: string;
  name: string;
  description: string;
  sourceLang: string;
  targetLang: string;
  entries: Array<{ word: string; definition: string }>;
}

const DICTIONARY_CATALOG: CatalogPack[] = [
  {
    id: "ar-ar-almujam",
    name: "المعجم العربي الوسيط (AR–AR)",
    description: "Essential Arabic-to-Arabic classical & literary definitions for Islamic, poetry, and Tajweed texts.",
    sourceLang: "ar",
    targetLang: "ar",
    entries: [
      { word: "مقدمة", definition: "ما يُقدَّم بين يدي الكتاب أو العلم تمهيداً له وبياناً لمقاصده." },
      { word: "قارئ", definition: "من يتلو القرآن أو يقرأ الكتاب متدبراً ألفاظه ومعانيه." },
      { word: "واجب", definition: "ما يَلزم الإتيان به شرعاً أو عقلاً، ويثاب فاعله." },
      { word: "محتم", definition: "لازمٌ ومفروضٌ لا بدّ منه ولا محيد عنه." },
      { word: "الشروع", definition: "الابتداء في العمل أو الدخول في الأمر." },
      { word: "مخارج", definition: "جمع مَخرَج؛ وهو الموضع الذي يخرج منه الحرف ويتميز به عن غيره." },
      { word: "الصفات", definition: "جمع صفة؛ وهي الكيفية العارضة للحرف عند النطق به كالجهر والهمس والشدة." },
      { word: "يلفظوا", definition: "ينطقوا بالكلام ويخرجوه من أفواههم على الوجه الصحيح." },
      { word: "أفصح", definition: "أبلغ وأوضح وأسلم من العيوب اللغوية واللحن." },
      { word: "التجويد", definition: "التحسين؛ وفي الاصطلاح إخراج كل حرف من مخرجه وإعطاؤه حقه ومستحقه." },
      { word: "المواقف", definition: "مواضع الوقف والابتداء في تلاوة القرآن الكريم." },
      { word: "المصاحف", definition: "جمع مُصحَف؛ وهو الكتاب الذي جُمع فيه القرآن الكريم بين دفتين." },
      { word: "مقطوع", definition: "الكلمة التي كُتبت مفصولة عما بعدها في الرسم العثماني." },
      { word: "موصول", definition: "الكلمة التي كُتبت متصلة بما بعدها في الرسم العثماني." },
      { word: "أنثى", definition: "خلاف الذكر؛ وتاء التأنيث هي التاء الدالة على المؤنث (المفتوحة أو المربوطة)." },
      { word: "حكمة", definition: "وضع الشيء في موضعه الصحيح؛ والإصابة في القول والعمل." },
      { word: "معرفة", definition: "إدراك الشيء على ما هو عليه؛ والعلم والفهم." },
      { word: "بلاغة", definition: "مطابقة الكلام لمقتضى الحال مع فصاحته." },
      { word: "كتاب", definition: "ما كُتب وجُمع في صحف أو مجلد واحد." },
      { word: "قراءة", definition: "تتبع الكلمات المكتوبة والنطق بها وفهم معانيها." },
    ],
  },
  {
    id: "ar-en-essential",
    name: "Arabic–English Essential (AR–EN)",
    description: "Core Arabic-to-English dictionary for quick bilingual reading lookups.",
    sourceLang: "ar",
    targetLang: "en",
    entries: [
      { word: "مقدمة", definition: "Introduction, preface, prolegomenon" },
      { word: "واجب", definition: "Obligatory, duty, necessary" },
      { word: "محتم", definition: "Inevitable, incumbent, mandatory" },
      { word: "الشروع", definition: "Beginning, commencing, embarking upon" },
      { word: "مخارج", definition: "Articulation points (of letters), exits" },
      { word: "الصفات", definition: "Attributes, characteristics, qualities" },
      { word: "أفصح", definition: "Most eloquent, clearest, purest (language)" },
      { word: "التجويد", definition: "Tajweed; proper recitation and pronunciation of the Quran" },
      { word: "كتاب", definition: "Book, scripture, writing" },
      { word: "معرفة", definition: "Knowledge, cognition, awareness" },
      { word: "حكمة", definition: "Wisdom, sagacity, philosophy" },
      { word: "قراءة", definition: "Reading, recitation" },
      { word: "بلاغة", definition: "Eloquence, rhetoric" },
      { word: "علم", definition: "Knowledge, science, learning" },
      { word: "أدب", definition: "Literature, etiquette, refinement" },
    ],
  },
  {
    id: "en-ar-almawred",
    name: "English–Arabic Concise (EN–AR)",
    description: "English-to-Arabic translations for literature, essays, and non-fiction.",
    sourceLang: "en",
    targetLang: "ar",
    entries: [
      { word: "ephemeral", definition: "عابر، زائل، قصير الأمد" },
      { word: "eloquent", definition: "فصيح، بليغ، طلق اللسان" },
      { word: "serendipity", definition: "صدفة سعيدة، توفيق غير متوقع" },
      { word: "ubiquitous", definition: "منتشر في كل مكان، واسع الانتشار" },
      { word: "resilient", definition: "مرن، قادر على التكيف والتعافي بسرعة" },
      { word: "pragmatic", definition: "عملي، واقعي" },
      { word: "ambiguous", definition: "غامض، يحتمل أكثر من معنى" },
      { word: "meticulous", definition: "دقيق جداً، شديد العناية بالتفاصيل" },
      { word: "paradigm", definition: "نموذج، نمط فكري سائد" },
      { word: "catalyst", definition: "محفز، عامل مساعد على التغيير" },
      { word: "altruism", definition: "إيثار، حب الخير للآخرين" },
      { word: "cogent", definition: "مقنع، قوي الحجة" },
      { word: "lucid", definition: "واضح، جلي، مشرق" },
      { word: "nuance", definition: "فارق دقيق، تدرج لطيف في المعنى" },
      { word: "synthesis", definition: "تركيب، دمج الأفكار لتكوين كل جديد" },
    ],
  },
  {
    id: "en-en-concise",
    name: "English–English Concise (EN–EN)",
    description: "Clean English definitions for advanced vocabulary and literary terms.",
    sourceLang: "en",
    targetLang: "en",
    entries: [
      { word: "ephemeral", definition: "Lasting for a very short time; transitory." },
      { word: "eloquent", definition: "Fluent, persuasive, and expressive in speaking or writing." },
      { word: "serendipity", definition: "The occurrence of finding valuable or agreeable things not sought for." },
      { word: "ubiquitous", definition: "Present, appearing, or found everywhere." },
      { word: "resilient", definition: "Able to withstand or recover quickly from difficult conditions." },
      { word: "pragmatic", definition: "Dealing with things sensibly and realistically rather than theoretically." },
      { word: "ambiguous", definition: "Open to more than one interpretation; not having one obvious meaning." },
      { word: "meticulous", definition: "Showing great attention to detail; very careful and precise." },
      { word: "paradigm", definition: "A typical example, pattern, or conceptual framework of something." },
      { word: "nuance", definition: "A subtle difference in or shade of meaning, expression, or sound." },
    ],
  },
  {
    id: "ar-ar-lisan",
    name: "مختصر لسان العرب (AR–AR)",
    description: "Classical Arabic roots and lexical explanations from Lisan al-Arab.",
    sourceLang: "ar",
    targetLang: "ar",
    entries: [
      { word: "علم", definition: "العِلمُ: نقيضُ الجهل، وإدراك الشيء بحقيقته." },
      { word: "أدب", definition: "الأدبُ: الذي يتأدب به الأديب من الناس، سُمي أدباً لأنه يأدب الناس إلى المحامد." },
      { word: "فصاحة", definition: "الفَصاحةُ: البيانُ والظهور، يُقال أفصح الصبح إذا بدا ضوؤه." },
      { word: "نحو", definition: "النَّحوُ: القصدُ والطريق، وفي الاصطلاح علم بأصول يُعرف بها أحوال أواخر الكلم." },
      { word: "صرف", definition: "الصَّرفُ: ردُّ الشيء عن وجهه، وفي اللغة تحويل الأصل الواحد إلى أمثلة مختلفة." },
    ],
  },
  {
    id: "ar-ar-tajweed",
    name: "مصطلحات التجويد والعلوم الشرعية (AR–AR/EN)",
    description: "Specialized Tajweed, Qira'at, and Islamic sciences terminology.",
    sourceLang: "ar",
    targetLang: "ar",
    entries: [
      { word: "إدغام", definition: "إدخال حرف ساكن في حرف متحرك بحيث يصيران حرفاً واحداً مشدداً. (Assimilation / Idgham)" },
      { word: "إظهار", definition: "إخراج كل حرف من مخرجه من غير غنة كاملة في الحرف المظهر. (Clear pronunciation / Izhar)" },
      { word: "إخفاء", definition: "النطق بالحرف بصفة بين الإظهار والإدغام عارٍ عن التشديد مع بقاء الغنة. (Concealment / Ikhfa)" },
      { word: "إقلاب", definition: "قلب النون الساكنة أو التنوين ميماً مخفاة بغنة قبل الباء. (Conversion / Iqlab)" },
      { word: "قلقلة", definition: "اضطراب الحرف الساكن في مخرجه عند النطق به حتى يُسمع له نبرة قوية (قطب جد). (Echoing / Qalqalah)" },
      { word: "غنة", definition: "صوت لذيذ مركب في جسم النون والميم يخرج من الخيشوم. (Nasalization / Ghunnah)" },
      { word: "مد", definition: "إطالة الصوت بحرف من حروف المد واللين. (Elongation / Madd)" },
      { word: "تفخيم", definition: "سمن يدخل على جسم الحرف فيمتلئ الفم بصداه. (Heavy pronunciation / Tafkhim)" },
      { word: "ترقيق", definition: "نحول يدخل على جسم الحرف فلا يمتلئ الفم بصداه. (Light pronunciation / Tarqiq)" },
    ],
  },
  {
    id: "ar-en-idioms",
    name: "Classical & Literary Arabic Idioms (AR–EN)",
    description: "Common classical Arabic expressions, connectors, and literary phrases.",
    sourceLang: "ar",
    targetLang: "en",
    entries: [
      { word: "وبعد", definition: "And thereafter / To proceed (traditional transition after praising God)" },
      { word: "لا سيما", definition: "Especially, particularly, above all" },
      { word: "بيد أن", definition: "However, nevertheless, except that" },
      { word: "فيما", definition: "In what, regarding what, while" },
      { word: "إذ", definition: "Since, because, when, behold" },
    ],
  },
  {
    id: "en-en-thesaurus",
    name: "English Synonyms & Thesaurus (EN–EN)",
    description: "Rich synonyms and nuanced alternatives for English reading.",
    sourceLang: "en",
    targetLang: "en",
    entries: [
      { word: "ephemeral", definition: "Synonyms: fleeting, transient, momentary, brief, short-lived" },
      { word: "eloquent", definition: "Synonyms: articulate, expressive, fluent, silver-tongued, persuasive" },
      { word: "lucid", definition: "Synonyms: clear, intelligible, transparent, coherent, pellucid" },
      { word: "resilient", definition: "Synonyms: hardy, adaptable, tough, buoyant, flexible" },
      { word: "meticulous", definition: "Synonyms: thorough, scrupulous, painstaking, exact, fastidious" },
    ],
  },
];

export async function GET() {
  try {
    const dir = getDictionaryStorageDir();
    let files: string[] = [];
    try {
      files = await fs.readdir(dir);
    } catch {
      files = [];
    }

    const catalog = DICTIONARY_CATALOG.map((pack) => {
      const filename = `${pack.id}.json`;
      const installed = files.includes(filename);
      return {
        id: pack.id,
        name: pack.name,
        description: pack.description,
        sourceLang: pack.sourceLang,
        targetLang: pack.targetLang,
        entryCount: pack.entries.length,
        installed,
      };
    });

    return NextResponse.json({ catalog });
  } catch (error) {
    console.error("GET /api/dictionaries/catalog error:", error);
    return NextResponse.json({ error: "Failed to load dictionary catalog" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body.id || "");
    const pack = DICTIONARY_CATALOG.find((p) => p.id === id);

    if (!pack) {
      return NextResponse.json({ error: "Dictionary pack not found" }, { status: 404 });
    }

    const dir = getDictionaryStorageDir();
    await ensureDir(dir);

    const payload = pack.entries.map((e) => ({
      word: e.word,
      definition: e.definition,
      sourceLang: pack.sourceLang,
      targetLang: pack.targetLang,
      dictionaryName: pack.name,
    }));

    const filePath = path.join(dir, `${pack.id}.json`);
    await fs.writeFile(filePath, JSON.stringify(payload, null, 2), "utf-8");

    return NextResponse.json({
      installed: true,
      id: pack.id,
      entryCount: payload.length,
    });
  } catch (error) {
    console.error("POST /api/dictionaries/catalog error:", error);
    return NextResponse.json({ error: "Failed to install dictionary" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id") || "";
    if (!id || !/^[a-z0-9-]+$/i.test(id)) {
      return NextResponse.json({ error: "Invalid dictionary id" }, { status: 400 });
    }

    const dir = getDictionaryStorageDir();
    const filePath = path.join(dir, `${id}.json`);
    await fs.unlink(filePath).catch(() => {});

    return NextResponse.json({ removed: true, id });
  } catch (error) {
    console.error("DELETE /api/dictionaries/catalog error:", error);
    return NextResponse.json({ error: "Failed to remove dictionary" }, { status: 500 });
  }
}

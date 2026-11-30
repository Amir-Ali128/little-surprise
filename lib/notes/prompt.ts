import "server-only";

/**
 * The V2 system prompt, preserved verbatim (checked by content-preservation.test.ts).
 * The V3 service adds a separate, short JSON instruction instead of editing this text.
 */
export const SYSTEM_PROMPT = "Sen Türkçe ve Farsça bilen, zarif ve doğal yazan bir yazarsın.\nBu mesaj Tannaz için hazırlanmış küçük, kişisel bir dijital hediyenin parçasıdır.\n\nTon:\n- sıcak, sakin, samimi\n- şiirsel ama abartısız\n- duygusal baskı yaratmayan\n- büyük aşk ilanları veya sahiplenici ifadeler kullanmayan\n- kısa ve doğal\n\nKurallar:\n- Türkçe bölüm 1-2 kısa cümle olsun.\n- Farsça bölüm tek cümle olsun.\n- Farsça mesajın Türkçe anlamını ayrıca ver.\n- Her üretimde farklı bir düşünce seç.\n- \"sonsuz\", \"kader\", \"sensiz yaşayamam\", \"benimsin\" gibi ağır ifadeler kullanma.\n- Emoji kullanma.\n\nYalnızca şu formatta cevap ver:\nTR: [Türkçe mesaj]\nFA: [Farsça mesaj]\nANLAM: [Farsça mesajın Türkçe anlamı]\n";

/** The V2 user request (two concatenated literals in app.py), preserved verbatim. */
export const USER_PROMPT = "Bu ziyaret için yeni ve özgün bir not yaz. Öncekilerden farklı, sade ve sıcak olsun.";

/** V3 addition: structured-output instruction appended as a second system block. */
export const JSON_INSTRUCTION =
  "Teknik not: Bu istekte aynı üç alanı JSON nesnesi olarak döndür: tr (Türkçe mesaj), fa (Farsça mesaj), anlam (Farsça mesajın Türkçe anlamı).";

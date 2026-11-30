import "server-only";
import messages from "@/data/messages.json";
import type { GiftContent } from "@/lib/content/types";

/**
 * PROTECTED PERSONAL CONTENT — Little Surprise.
 *
 * Every string in `legacy` is copied verbatim from the V2 experience
 * (tests/fixtures/legacy/index.v2.html, commit 6694e09) and from the V2 Flask
 * backend messages. `tests/unit/content-preservation.test.ts` parses the frozen
 * V2 template and fails if any original sentence is missing, altered or
 * re-ordered here. Do not rewrite, shorten, translate or remove these strings.
 *
 * `v3` holds the few new interface labels added for the V3 scenes. They are
 * deliberately short, neutral and never pressuring.
 *
 * This module is `server-only`: it is rendered on the server after the
 * password gate and never bundled into public JavaScript.
 */
export const gift: GiftContent = {
  legacy: {
    documentTitle: "فرشته",
    login: {
      seal: "ف",
      eyebrow: "A small gift",
      title: "فرشته",
      subtitle: "Senin için saklanan küçük bir şey var.",
      placeholder: "şifreni gir...",
      ariaLabel: "Şifre",
      button: "Aç",
      errors: {
        empty: "Önce şifreyi yazmalısın.",
        wrong: "Şifre doğru değil.",
        network: "Şu anda bağlantı kurulamadı. Biraz sonra tekrar dene.",
        notConfigured: "Site şifresi sunucuda ayarlanmamış.",
        tooMany: "Çok fazla deneme. Bir dakika sonra tekrar deneyebilirsin.",
      },
    },
    stageLabel: "for Tannaz · برای تو",
    carbonHeartAria: "Karbon kalp detayı",
    angelAria: "Rose gold angel wings",
    angelWord: "فرشته",
    envelope: {
      miniFarsi: "فرشته",
      preview: "küçük bir şey, sadece senin için",
      seal: "ف",
      caption: "Bazen en küçük şeylerin içinde en çok emek saklıdır.",
      button: "Mektubu aç",
      opening: "açılıyor...",
    },
    scenes: [
      {
        index: "01 · FOR YOU",
        titleLead: "Melek olduğunu",
        titleRest: "bilmeyen meleğe.",
        leadFirst: true,
        copy: "Bu sayfa büyük bir şey söylemek için değil. Bir gün açıp yüzünde küçücük bir gülümseme bırakabilsin diye var.",
        next: "devam",
      },
      {
        index: "02 · A LITTLE THOUGHT",
        titleLead: "fark etmeden iz bırakır.",
        titleRest: "Bazı insanlar",
        leadFirst: false,
        copy: "Seninle geçen bazı anların neden aklımda kaldığını açıklamaya çalışmadım. Güzel olmaları yeterliydi.",
        next: "devam",
      },
      {
        index: "03 · فارسی",
        farsi: "فرشته‌ای که نمی‌دانست فرشته است",
        meaning: "Melek olduğunu bilmeyen melek.",
        next: "devam",
      },
      {
        index: "04 · WHY THIS EXISTS",
        titleLead: "küçük bir parça.",
        titleRest: "Bir kutuya sığmayan",
        leadFirst: false,
        copy: "Bunu senden bir şey beklediğim için hazırlamadım. Bir gün açıp, “bunu gerçekten benim için yapmış” diye düşünürsen yeter.",
        next: "son bir şey",
      },
      {
        index: "05 · JUST FOR THIS MOMENT",
        titleLead: "Yalnızca bu an için.",
        aiLabel: "✦ bu an için",
        loading: "Küçük bir not hazırlanıyor",
        newNote: "başka bir not ✦",
        next: "bitir",
      },
      {
        mark: "ف",
        index: "06 · THAT'S ALL",
        title: "Hepsi bu.",
        copy: "Sadece küçük bir sürpriz. Umarım açtığın anda, bir saniyeliğine bile olsa, yüzünü güldürmüştür.",
        signature: "— Amir",
        teaser: "Bu, kutunun içindeki her şey değildi.",
        teaserMark: "✦",
      },
    ],
    footer: "BLACK HEART · ROSE ANGEL · LITTLE SURPRISE",
    easter: {
      heart: "♥",
      title: "Bunu bulacağını tahmin etmiştim.",
      copy: "Bazı küçük şeyler herkes için görünür olmak zorunda değil.",
      farsi: "پیدایش کردی.",
      close: "sakla",
    },
    noteStatus: {
      loading: "Küçük bir not hazırlanıyor…",
      wait: "Yeni not için {s} saniye bekle ✦",
      failed: "Not şu anda hazırlanamadı.",
      offline: "Not şu anda hazırlanamadı. Biraz sonra tekrar deneyebilirsin.",
      unauthorized: "Yetkisiz erişim.",
      cooldown: "Yeni not için biraz bekle.",
      notReady: "Mesaj servisi hazır değil.",
      notNow: "Mesaj şu anda hazırlanamadı.",
    },
  },
  messages,
  v3: {
    giftBoxHint: "dokun",
    skip: "atla",
    music: { on: "müzik", off: "sessiz", label: "Piyano" },
    sound: { on: "efektler", off: "efektsiz" },
    motion: { full: "tam hareket", calm: "sakin hareket" },
    atmosphere: {
      title: "Atmosfer",
      manual: "Kendin seç",
      auto: "Otomatik",
      names: {
        obsidian: "Obsidyen gece",
        roseGarden: "Gece gül bahçesi",
        constellation: "Takımyıldızı",
        carbon: "Karbon & rose gold",
        dawn: "Fildişi şafak",
      },
    },
    lab: {
      open: "✦ gece atölyesi",
      title: "Gece atölyesi",
      intro: "Buradaki her şey isteğe bağlı ve cihazında çalışır. Yazdıkların ya da seçtiğin görsel hiçbir yere gönderilmez, saklanmaz.",
      textLabel: "Bir kelime ya da cümle (TR · FA · EN)",
      textPlaceholder: "örn. gece, yıldız, huzur…",
      textAction: "benzer notları bul",
      toneNote: "Model yalnızca metnin genel tonunu tahmin eder ve sadece ışığı ayarlar; kimsenin duygularını okumaz.",
      imageLabel: "Bir görsel seç (isteğe bağlı)",
      imageNote: "Görsel cihazında sınıflandırılır; yüklenmez.",
      similar: "Benzer notlar",
      unsure: "emin değilim",
      loadingModel: "model yükleniyor…",
      modelFailed: "Model yüklenemedi; manuel seçimler çalışmaya devam ediyor.",
      close: "kapat",
      constellationHint: "Yıldızlara dokun.",
      toneTitle: "Ton tahmini",
      tone: { soft: "olumlu yönlü", heavy: "olumsuz yönlü", unsure: "belirsiz" },
      suggested: "Önerilen atmosfer",
      apply: "uygula",
      prefsTitle: "Tercihlerine göre",
      prefs: {
        light: { label: "Işık", dim: "loş", soft: "yumuşak", bright: "aydınlık" },
        feel: { label: "His", calm: "sakin", dreamy: "rüya gibi", lively: "canlı" },
        motif: { label: "Motif", roses: "güller", stars: "yıldızlar", carbon: "karbon", wings: "kanatlar" },
      },
      image: { roses: "gül", other_flowers: "çiçek", not_flower: "diğer", unsure: "emin değilim" },
      neural: "nöral",
      lexical: "sözcüksel",
    },
  },
};

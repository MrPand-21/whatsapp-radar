import { createContext, useContext } from "react";

export type Lang = "en" | "tr";

const en = {
  locale: "en-GB",
  everything: "Everything", focus: "Focus", weekly: "Weekly",
  refresh: "Refresh", settings: "Settings", neverRead: "Never read", neverReadChats: "Chats that are never read",
  newest: (x: string) => `Newest message ${x} ago`,
  reading: "Reading WhatsApp", asking: (a: number, b: number, who: string) => `${who} is reading ${a} of ${b} chats`,
  opening: "Opening", readingChats: "Reading your chats", fewSeconds: "This takes a few seconds.",
  nothingYet: "Nothing to show yet", pressRefresh: "Press Refresh to read WhatsApp.",
  notAnswering: "The radar is not answering", tryAgain: "Try again", openSettings: "Open settings",
  couldNotRefresh: "Could not refresh", notSaved: "Not saved", undo: "Undo",
  needs: "Needs you", later: "Later", owed: "They owe you", quiet: "Gone quiet", settled: "Settled",
  needsNone: "Nobody is waiting for you.", laterNone: "Things you put off land here.", owedNone: "Nobody owes you anything.",
  quietNone: "Nobody has gone quiet.", settledNone: "Nothing settled yet.", allClear: "All clear", empty: "Empty",
  you: "You", youPromised: "You promised", theyPromised: "They promised",
  todo: "For you to do", promise: "You promised", plan: "Plan left open", putOff: "put off",
  done: "Done", putLater: "Later", settle: "Settle", reopen: "Reopen",
  settleHint: "Off the list until they write again", reopenHint: "Put it back on the list",
  isSettled: (n: string) => `${n} is settled`, isOpen: (n: string) => `${n} is open again`,
  messages: (n: string) => `${n} messages`, group: "Group", pickOne: "Choose a chat to see it here.",
  excludedText: "This chat is never read, so only its dates are known. Open WhatsApp to see it.", noMessages: "No messages to show.",
  tags: {
    priority: () => "Priority", resolved: () => "Settled by you", bot: () => "Automated account",
    followed: (v: string) => `You have since talked to ${v}`, called: () => "You called since", reacted: (v: string) => `You reacted ${v}`,
    asker: (v: string) => `Asked by ${v}`, unread: (v: string) => `${v} unread`, frequent: () => "You talk often",
    mine_last: () => "You wrote last", theirs_last: () => "They wrote last",
  } as Record<string, (v: string) => string>,
  weeklyAbout: "The last 12 weeks, from counts and times only.", charts: "Charts", table: "Table", weekOf: "Week of",
  thisWeek: "this week so far", aWeek: (d: string) => `week of ${d}`, now: "Now", none: "none",
  minutes: "min", hours: "h", days: "d",
  m: { people: "People you wrote to", reply: "Your typical reply time", sent: "Messages you sent", received: "Messages you got", fresh: "New chats" },
  about: { people: "one-to-one chats", reply: "half your replies were faster", sent: "one-to-one chats", received: "one-to-one chats", fresh: "first message ever" },
  rings: { today: "Today", week: "This week", month: "This month" },
  replyTo: (n: string) => `Reply to ${n}`, send: "Send", copyOpen: "Copy and open WhatsApp", sentTo_: (n: string) => `Sent to ${n}`, allowSend: "Send without WhatsApp opening",
  replySteps: {
    filled: "Your reply is waiting in WhatsApp. Press Return there to send it.",
    copied: "WhatsApp gives no direct way into this chat. Your reply is copied: open the chat and paste it.",
    unsure: "WhatsApp has not confirmed it. Look there before you send it again.",
    missing: "WhatsApp was not found on this Mac.",
    failed: "That did not work. Your text is still here.",
  },
  pickTitle: "Which chats should never be read?",
  sentTo: {
    claude_code: "Recent messages from active chats go to Anthropic through your Claude Code account, which writes the summaries.",
    claude: "Recent messages from active chats go to Anthropic with your API key. Claude writes the summaries.",
    gemma: "Recent messages from active chats go to Amazon Bedrock in Frankfurt with your key. Gemma writes the summaries.",
  },
  pickAbout: "Switch off any chat you do not want sent, such as those with patients or clients. Its messages are never read, stored or sent.",
  firstName: "Your first name", firstNameWhy: "Used to spot questions asked to you in groups.",
  counts: (a: number, b: number) => `${a} never read, ${b} can be read`,
  agree: "Agree and start", save: "Save", cancel: "Cancel", close: "Close", listing: "Listing your chats", notReadable: "WhatsApp could not be read",
  people: "People", groups: "Groups", search: "Search all chats", canRead: "Can be read",
  row: (n: string, d: string, a: boolean) => `${n} messages, last ${d}${a ? ", archived" : ""}`,
  noMatch: "No chat has that name.", noChats: "No chats here.", canReadChat: (n: string) => `${n} can be read`,
  language: "Language", languageAbout: "Changing it writes every summary again, so recent messages are sent once more.",
  ai: "Who writes the summaries", manageChats: "Choose chats",
  ais: {
    claude_code: { name: "Claude Code", by: "Your Claude sign-in", about: "No key needed. Counts towards your Claude plan's limits." },
    claude: { name: "Claude API", by: "Your API key", about: "Billed to your key by Anthropic. Create one at platform.claude.com. It starts with sk-ant-." },
    gemma: { name: "Gemma", by: "Your Amazon Bedrock key", about: "Gemma 4 31B in Frankfurt, billed by Amazon. Create a key in the AWS console under Bedrock, API keys." },
  },
  goesTo: { claude_code: "Messages go to Anthropic.", claude: "Messages go to Anthropic.", gemma: "Messages go to Amazon." },
  apiKey: "API key", keySaved: "A key is saved in your Mac's Keychain.", replaceKey: "Paste a new key to replace it", pasteKey: "Paste your key",
  removeKey: "Remove key", use: (n: string) => `Use ${n}`, inUse: "In use", checkKey: "Save and use", using: (n: string) => `${n} writes the summaries now`,
  codeMissing: "Claude Code was not found on this Mac. Install it from claude.com/claude-code and sign in.",
  problems: {
    missing: ["Claude Code is not on this Mac", "Install it from claude.com/claude-code, or choose another AI in Settings. The lists still work without summaries."],
    signed_out: ["Claude Code is signed out", "Open Terminal, run claude and sign in, then refresh. The lists still work without summaries."],
    limit: ["The AI's limit is reached", "Chats that were not read yet are read at the next refresh after the limit resets."],
    no_key: ["The chosen AI has no key yet", "Add one in Settings, or choose another AI."],
    bad_key: ["The key was not accepted", "Check that you copied all of it and that it belongs to the chosen service."],
    no_credit: ["The account behind the key has no credit", "Add credit there, then refresh."],
    offline: ["The AI could not be reached", "Check your connection, then refresh."],
    no_whatsapp: ["WhatsApp was not found", "Install the WhatsApp desktop app and sign in."],
    no_access: ["macOS is blocking WhatsApp's data", "Open System Settings, Privacy & Security, Full Disk Access, and allow WhatsApp Radar."],
    stopped: ["The last refresh was interrupted", "Refresh to finish it."],
  } as Record<string, [string, string]>,
  someFailed: (n: number) => `${n} ${n === 1 ? "chat" : "chats"} could not be summarised`, notFinished: "The last refresh did not finish",
};

const tr: typeof en = {
  locale: "tr-TR",
  everything: "Hepsi", focus: "Odak", weekly: "Haftalık",
  refresh: "Yenile", settings: "Ayarlar", neverRead: "Okunmaz", neverReadChats: "Hiç okunmayan sohbetler",
  newest: (x) => `Son mesaj ${x} önce`,
  reading: "WhatsApp okunuyor", asking: (a, b, who) => `${who} okuyor: ${a} / ${b} sohbet`,
  opening: "Açılıyor", readingChats: "Sohbetlerin okunuyor", fewSeconds: "Birkaç saniye sürer.",
  nothingYet: "Henüz gösterilecek bir şey yok", pressRefresh: "WhatsApp'ı okumak için Yenile'ye bas.",
  notAnswering: "Radar yanıt vermiyor", tryAgain: "Tekrar dene", openSettings: "Ayarları aç",
  couldNotRefresh: "Yenilenemedi", notSaved: "Kaydedilemedi", undo: "Geri al",
  needs: "Cevap bekleyenler", later: "Döneceklerim", owed: "Bana dönecekler", quiet: "Sessiz", settled: "Hallolanlar",
  needsNone: "Cevap bekleyen kimse yok.", laterNone: "Ertelediklerin burada durur.", owedNone: "Sana söz verip dönmeyen kimse yok.",
  quietNone: "Sessizleşen kimse yok.", settledNone: "Henüz hallolan bir şey yok.", allClear: "Her şey tamam", empty: "Boş",
  you: "Sen", youPromised: "Söz verdin", theyPromised: "Söz verdiler",
  todo: "Senden beklenen", promise: "Verdiğin söz", plan: "Havada kalan plan", putOff: "döneceğim",
  done: "Hallettim", putLater: "Döneceğim", settle: "Hallettim", reopen: "Geri al",
  settleHint: "Yeniden yazana kadar listeden çıkar", reopenHint: "Listeye geri koy",
  isSettled: (n) => `${n} halloldu`, isOpen: (n) => `${n} yeniden açık`,
  messages: (n) => `${n} mesaj`, group: "Grup", pickOne: "Görmek için bir sohbet seç.",
  excludedText: "Bu sohbet hiç okunmuyor, yalnızca tarihleri biliniyor. Görmek için WhatsApp'ı aç.", noMessages: "Gösterilecek mesaj yok.",
  tags: {
    priority: () => "Öncelikli", resolved: () => "Elle kapattın", bot: () => "Otomatik hesap",
    followed: (v) => `Sonra ${v} ile konuştun`, called: () => "Sonra aradın", reacted: (v) => `${v} bıraktın`,
    asker: (v) => `Soran: ${v}`, unread: (v) => `${v} okunmamış`, frequent: () => "Sık yazıştığın",
    mine_last: () => "Son sen yazdın", theirs_last: () => "Son o yazdı",
  },
  weeklyAbout: "Son 12 hafta, yalnızca sayılar ve saatlerden.", charts: "Grafik", table: "Tablo", weekOf: "Hafta",
  thisWeek: "bu hafta, şu ana kadar", aWeek: (d) => `${d} haftası`, now: "Şimdi", none: "yok",
  minutes: "dk", hours: "sa", days: "gün",
  m: { people: "Yazdığın kişi", reply: "Ortanca cevap süren", sent: "Gönderdiğin mesaj", received: "Aldığın mesaj", fresh: "Yeni sohbet" },
  about: { people: "birebir sohbetler", reply: "cevaplarının yarısı daha hızlıydı", sent: "birebir sohbetler", received: "birebir sohbetler", fresh: "ilk kez yazışılan" },
  rings: { today: "Bugün", week: "Bu hafta", month: "Bu ay" },
  replyTo: (n) => `${n} için cevap yaz`, send: "Gönder", copyOpen: "Kopyala ve WhatsApp'ı aç", sentTo_: (n) => `${n} için cevabın gitti`, allowSend: "WhatsApp açılmadan gönder",
  replySteps: {
    filled: "Cevabın WhatsApp'ta hazır. Göndermek için orada Return'e bas.",
    copied: "WhatsApp bu sohbeti doğrudan açtırmıyor. Cevabın kopyalandı: sohbeti açıp yapıştır.",
    unsure: "WhatsApp henüz onaylamadı. Yeniden göndermeden önce oraya bak.",
    missing: "Bu Mac'te WhatsApp bulunamadı.",
    failed: "Olmadı. Yazdığın metin hâlâ burada.",
  },
  pickTitle: "Hangi sohbetler hiç okunmasın?",
  sentTo: {
    claude_code: "Hareketli sohbetlerin son mesajları, Claude Code hesabınla Anthropic'e gider ve özetleri orada yazılır.",
    claude: "Hareketli sohbetlerin son mesajları, API anahtarınla Anthropic'e gider. Özetleri Claude yazar.",
    gemma: "Hareketli sohbetlerin son mesajları, anahtarınla Frankfurt'taki Amazon Bedrock'a gider. Özetleri Gemma yazar.",
  },
  pickAbout: "Gönderilmesini istemediğin sohbetleri kapat, örneğin hasta veya müşteri sohbetlerini. Onların mesajları hiç okunmaz, saklanmaz, gönderilmez.",
  firstName: "Adın", firstNameWhy: "Gruplarda sana sorulan soruları bulmak için.",
  counts: (a, b) => `${a} sohbet okunmaz, ${b} sohbet okunabilir`,
  agree: "Kabul et ve başla", save: "Kaydet", cancel: "Vazgeç", close: "Kapat", listing: "Sohbetlerin listeleniyor", notReadable: "WhatsApp okunamadı",
  people: "Kişiler", groups: "Gruplar", search: "Bütün sohbetlerde ara", canRead: "Okunabilir",
  row: (n, d, a) => `${n} mesaj, son ${d}${a ? ", arşivde" : ""}`,
  noMatch: "Bu adda bir sohbet yok.", noChats: "Burada sohbet yok.", canReadChat: (n) => `${n} okunabilir`,
  language: "Dil", languageAbout: "Değiştirince bütün özetler yeniden yazılır, yani son mesajlar bir kez daha gönderilir.",
  ai: "Özetleri kim yazsın", manageChats: "Sohbetleri seç",
  ais: {
    claude_code: { name: "Claude Code", by: "Claude girişin", about: "Anahtar gerekmez. Claude planının limitlerinden düşer." },
    claude: { name: "Claude API", by: "API anahtarın", about: "Ücreti Anthropic anahtarına yazar. Anahtarı platform.claude.com'da oluştur. sk-ant- ile başlar." },
    gemma: { name: "Gemma", by: "Amazon Bedrock anahtarın", about: "Frankfurt'ta Gemma 4 31B, ücretini Amazon alır. Anahtarı AWS konsolunda Bedrock, API keys altında oluştur." },
  },
  goesTo: { claude_code: "Mesajlar Anthropic'e gider.", claude: "Mesajlar Anthropic'e gider.", gemma: "Mesajlar Amazon'a gider." },
  apiKey: "API anahtarı", keySaved: "Mac'inin Anahtar Zinciri'nde kayıtlı bir anahtar var.", replaceKey: "Değiştirmek için yeni anahtar yapıştır", pasteKey: "Anahtarını yapıştır",
  removeKey: "Anahtarı sil", use: (n) => `${n} kullan`, inUse: "Kullanılıyor", checkKey: "Kaydet ve kullan", using: (n) => `Özetleri artık ${n} yazıyor`,
  codeMissing: "Bu Mac'te Claude Code bulunamadı. claude.com/claude-code adresinden kur ve giriş yap.",
  problems: {
    missing: ["Bu Mac'te Claude Code yok", "claude.com/claude-code adresinden kur ya da Ayarlar'dan başka bir yapay zekâ seç. Listeler özetsiz de çalışır."],
    signed_out: ["Claude Code'da oturum kapalı", "Terminal'i aç, claude yazıp giriş yap, sonra yenile. Listeler özetsiz de çalışır."],
    limit: ["Yapay zekânın limiti doldu", "Okunmayan sohbetler, limit açıldıktan sonraki ilk yenilemede okunur."],
    no_key: ["Seçtiğin yapay zekânın anahtarı yok", "Ayarlar'dan ekle ya da başka birini seç."],
    bad_key: ["Anahtar kabul edilmedi", "Tamamını kopyaladığından ve seçtiğin hizmete ait olduğundan emin ol."],
    no_credit: ["Anahtarın hesabında bakiye yok", "Oradan bakiye ekle, sonra yenile."],
    offline: ["Yapay zekâya ulaşılamadı", "Bağlantını kontrol et, sonra yenile."],
    no_whatsapp: ["WhatsApp bulunamadı", "WhatsApp masaüstü uygulamasını kur ve giriş yap."],
    no_access: ["macOS WhatsApp verisini engelliyor", "Sistem Ayarları, Gizlilik ve Güvenlik, Tam Disk Erişimi altında WhatsApp Radar'a izin ver."],
    stopped: ["Son yenileme yarıda kaldı", "Tamamlamak için yenile."],
  },
  someFailed: (n) => `${n} sohbet özetlenemedi`, notFinished: "Son yenileme bitmedi",
};

export type Words = typeof en;
export const words: Record<Lang, Words> = { en, tr };

const Speech = createContext<Words>(en);
export const SpeechProvider = Speech.Provider;
export const useWords = () => useContext(Speech);

export function ago(w: Words, seconds: number): string {
  const gap = w.locale === "tr-TR" ? " " : "";
  const unit = (n: number, en: string, tr: string) => `${n}${gap}${gap ? tr : en}`;
  if (seconds < 3600) return unit(Math.max(1, Math.floor(seconds / 60)), "m", "dk");
  if (seconds < 86400) return unit(Math.floor(seconds / 3600), "h", "sa");
  return unit(Math.floor(seconds / 86400), "d", "gün");
}

const MEDIA: Record<string, string> = {
  photo: "fotoğraf", video: "video", "voice message": "sesli mesaj", "contact card": "kişi kartı", location: "konum",
  document: "belge", gif: "gif", sticker: "çıkartma", poll: "anket",
};

/** The engine writes what is not text ("[photo]", calls) in English. */
export function said(w: Words, text: string): string {
  if (w.locale !== "tr-TR") return text;
  const media = /^\[([a-z ]+)\]/.exec(text);
  if (media && MEDIA[media[1]]) return text.replace(media[0], `[${MEDIA[media[1]]}]`);
  const call = /^\[(missed )?(video|voice) call: (.*?)(?:, (\d+) min)?\]$/.exec(text);
  if (!call) return text;
  const kind = call[2] === "video" ? "görüntülü arama" : "sesli arama";
  if (call[1]) return `[cevapsız ${kind}: aradı, açmadın]`;
  if (call[3].includes("no answer")) return `[${kind}: aradın, açmadı]`;
  return `[${kind}: ${call[3].startsWith("I called") ? "aradın" : "aradı"}, konuştunuz${call[4] ? `, ${call[4]} dk` : ""}]`;
}

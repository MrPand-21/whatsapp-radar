# whatsapp-radar

WhatsApp yazışmalarını **salt-okunur** okuyup rapor üreten kişisel araç: cevap bekleyenler,
uzun süredir yazışılmayan önemli kişiler, Exposure üyeleriyle açık konular.

## Nasıl çalışır

- WhatsApp'a **bağlanmaz**. Mac'teki WhatsApp masaüstü uygulamasının yerel veritabanını
  (`ChatStorage.sqlite`) geçici bir klasöre kopyalar, kopyayı salt-okunur açar, iş bitince siler.
- Bağlı cihaz eklenmez, QR okutulmaz, mesaj gönderilemez, okundu/çevrimiçi bilgisi oluşmaz.
- Veri yalnızca Mac'te WhatsApp açıkken günceldir.

## Gizlilik kuralları

- Bu depoda **yalnızca kod** bulunur. Mesaj, sohbet adı, rapor ve token depoya girmez
  (`.gitignore` + `hooks/pre-commit`).
- Tüm veri depo dışında durur: `~/Library/Application Support/whatsapp-radar/` (yalnızca sahibi okur).
- **Hariç listesi:** `chats.md` içinde işaretlenen sohbetlerin mesaj metni hiç okunmaz ve hiçbir
  modele gönderilmez. Liste onaylanmadan hiçbir mesaj metni okunmaz (`load_exclusions`).
- Analiz modeli: Gemma 4 31B, Amazon Bedrock (Frankfurt) üzerinden.
  Yalnızca cevap bekleyen ve hariç tutulmayan sohbetlerin son mesajları gönderilir. Anahtar macOS Anahtar
  Zinciri'nde durur (`whatsapp-radar-bedrock`). `--no-llm` ile hiçbir şey gönderilmez.

## Kurulum

Python 3.11+ yeterli, harici bağımlılık yok.

```bash
git config core.hooksPath hooks
```

## Kullanım

```bash
python3 -m radar chats     # sohbet listesini oluştur/güncelle (mesaj metni okumaz)
python3 -m radar pick      # tarayıcıda seçim ekranı: okunmayacak sohbetleri seç ve onayla
python3 -m radar report    # mesajları güncelle, Gemma'ya sor, panoyu aç (Ctrl+C ile kapanır)
python3 -m radar open      # panoyu son verilerle aç, WhatsApp'ı yeniden okumadan
python3 -m radar install   # arka plan servisi: pano hep açık, her gün 09:00'da ve her açılışta yenilenir
python3 -m radar uninstall # servisi kaldır
python3 -m radar status    # durum
python3 -m radar confirm   # hariç listesini onayla
```

Testler (sahte veritabanıyla çalışır, gerçek WhatsApp dosyalarına dokunmaz):

```bash
python3 -m unittest discover -s tests
```

## Yol haritası

1. Sohbet listesi ve hariç listesi (tamam)
2. Mesajları kendi veritabanımıza alma, hariç tutulanlar dışında (tamam)
3. Raporlar: cevapsızlar ve sessizleşen kişiler (tamam), Gemma ile konu ve cevap gerekip gerekmediği (tamam); gruplar ve verilen sözler (sırada)
4. Exposure üyelerini etiketleme, her sabah otomatik rapor (`launchd`)

## Panoda neler var

- **Cevap bekleyenler:** son mesajı karşı taraftan gelen ve Gemma'nın cevap gerektirdiğini söylediği sohbetler.
- **Söz ve plan:** verdiğin ama yerine getirdiğin görülmeyen sözler ve havada kalmış planlar (son yazanın sen olduğu sohbetler dahil).
- **Gruplar:** yazdığın gruplarda, son mesajından sonra sana yöneltilmiş sorular. Adın `settings.json` içindeki `me` alanından okunur.
- **Haftalık:** son 12 haftada yazdığın kişi sayısı, yeni kişiler, giden/gelen mesaj ve ortanca cevap süren. Yalnızca sayı ve saat kullanır, Gemma'ya bir şey gitmez.
- Her satır elle "Hallettim" diye kapatılabilir; o sohbete yeni mesaj gelene kadar kapalı kalır.

## Gmail ve Calendar (isteğe bağlı)

`python3 -m radar google <istemci.json>` ile bağlanır; izinler salt okunurdur (radar mail gönderemez, silemez, takvimi değiştiremez).
Yalnızca gönderdiğin maillerin alıcısı, konusu ve kısa özeti ile takvim etkinliklerinin başlığı, saati ve katılımcıları okunur.
Açık bir maddeyle aynı kişiyi anan mail ya da etkinlik varsa Gemma'ya "bu iş halledilmiş mi" diye sorulur; evet derse madde kapanır ve kanıtı gösterilir.
İstemci dosyası veri klasöründe, kalıcı izin anahtarı Anahtar Zinciri'nde durur. `python3 -m radar google --off` bağlantıyı kaldırır.

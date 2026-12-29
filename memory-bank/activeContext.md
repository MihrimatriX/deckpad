# Aktif bağlam

**Son güncelleme**: 2026-12-29

## Şu an

- **2026-12-29: sade indirme sayfası ve v1.1.1**. Kullanıcı: "tümünün minimal şekilde yapalım github pageslerini ai slop durmasınlar ve ilgili uygulamaya uygun olsunlar", "temiz olarak sıfırdan bir sürüm çık pacth olarak".
  - `docs/index.html` baştan yazıldı: sayfanın kendisi bir tuş takımı (uygulamadaki renkler, Ionicons simgeleri, gösterge camı); üç kurulum adımı da tuş. Barlow `docs/yazi/` altında, dış yazı tipi çağrısı yok.
  - v1.1.1'de uygulama kodu değişmedi; yalnız sürüm numarası arttı, dosyalar CI'da temiz derlenir. Gerçek telefonda ayrıca denenmedi.
- **2026-12-27: eksik taraması ve dört düzeltme (K-028)**, PR #6 ile `main`'e birleşti (`b90c33e`). Kullanıcı: "testleri sen yapma bana söyle ben yaparım", sonra "dört hatayı da düzelt, testleri ben yaparım".
  - Düzeltilen: kopunca takılı kalan tuş/bağlanma, canlılık denetimi (OBS ve StudioHub), bağlantı yokken yapılan düzenlemenin ezilmesi, profil adını değiştirme.
  - `tsc` temiz, testler ve CI geçti. Kullanıcı 2026-12-28'de "denedim sorun yok" dedi; hangi denemeleri yaptığını tek tek yazmadı.
  - **`v1.1.0` yayımda** (2026-12-28, etiket `b90c33e`): `StudioHub.exe` ve `DeckPad.apk`, Türkçe sürüm notu. `releases/latest/download` bağlantıları yeni dosyaları veriyor.
  - Bilgisayarın durumu: StudioHub kurulu değil, `%APPDATA%\StudioHub` yok (eşleştirme kodu yeni olacak). OBS 33.0.3 `C:\Program Files\OBS`'ta; WebSocket kapalı, panel ve betik ekli değil, koleksiyon "Başlıksız". Wi‑Fi "Ortak" profilde, StudioHub/OBS adlı güvenlik duvarı kuralı yok.
  - USB'de adb'ye bağlı cihaz telefon değil **Quest 3S**: `kur.ps1 -Apk` (`adb -d install`) DeckPad'i ona kurar. DevKit'teki ninja yine 1.10.2 (`lessons.md`'deki uzun yol hatası yerel APK derlemesinde geri gelebilir).
- **2026-12-27: son hâl paketi (K-027)**, dal `claude/clever-goodall-01rfyd`, PR #5 `main`'e birleşti. Paketler, güvenlik açıkları, Twitch sohbeti, izleyen tuşlar, Windows CI ve sürüm derlemesi.
- **2026-11-26: camlink bağı koptu (K-022)**, dal `claude/project-thread-ulwtlh`. Kullanıcı: "camlink ile olan olayı doğrudan kopart burdan … amacım kullanımı kolay ve güçlü bir yayın paneli". `suite-contracts.md` → `contracts.md` (CamLink bölümleri çıktı), CLAUDE.md'ler, README, hafıza bankası; `ObsConfigurator`'daki eski `deckpad-camlink.lua` taşıma kodu ve testi silindi.
  - Kullanıcıyla kurulan plan: (1) camlink bağı ✓, (2) günlük pürüzler ve canlı geri bildirim (bilgisayar ses düzeyi tuşta, tanınmayan QR uyarısı, dikey ızgara boşluğu, kayıt/yayın süresi), (3) ses mikseri sayfası ve hazır desteler (yayın, ders, sunum), (4) S22'de uçtan uca deneme ve v1.1 sürümü.
- **2026-11-26: plan 2. adım (günlük pürüzler) bitti**, aynı dal: bilgisayar ses tuşlarında düzey (`volume get`, contracts.md), dikey telefonda uzayan tuşlar (`deck/layout.ts`) ve iki satırlı durum ekranı (yayındaki sahne dahil), tanınmayan QR uyarısı (`obs/qr.ts` › `unknownQrHint`), `HubHost.Pair` dinlenen portu kullanır. Sırada 3. adım: ses mikseri sayfası ve hazır desteler.
- **2026-11-26: mikser sayfası (K-023)**, aynı dal: `components/Mixer.tsx`, `deck/mixer.ts`, `useObs.volumes`. Sırada hazır desteler (yayın, ders, sunum).
- **2026-11-27: ses ölçerleri ve canlı görüntü (K-024)**, dal `claude/project-thread-ulwtlh` (PR #1 birleşti, dal `main`'den yeniden açıldı). Kullanıcı rakip karşılaştırmasından sonra karar kartında "Ses ölçerleri ve sahne önizlemesi"ni seçti. Mikserde stereo ölçer (`obs/meters.ts`), sahne tuşlarında küçük görüntü ve Sahneler sayfasında program/önizleme görüntüsü (`obs/thumbs.ts`, `components/LivePreview.tsx`), ayar "Canlı sahne görüntüleri", sayfa ayarı "Canlı önizleme". Rakiplerdeki öteki açıklar (sırasıyla): otomasyon (tetikleyici, koşul, uzun basma; hazır desteler buraya), Twitch/YouTube sohbeti, küçükler (OBS profili/sahne koleksiyonu, geri sayım, yayın geçmişi). Gerçek telefon denemesi ve v1.1 hâlâ bekliyor.
- **2026-12-04: sade arayüz (K-025)**, dal `claude/project-thread-da3tcw`. Kullanıcı: "Kullanım açısından kolaylık ne seviyede sence ui için oldukça basit ve kolay birşey istiyorum". Değerlendirme (10 üzerinden 6: şık ama aynı anda çok şey gösteriyor) ve yedi öneri sunuldu; kullanıcı karar kartında hepsini seçti. Beş sabit sekme, 8 tuşlu Ana sayfa, sade durum ekranı + uyarılar, Sahneler boşluğu, mikserde Türkçe adlar, "Yayına al" yalnız stüdyo modunda, basılı tutarken dolan tuş. Telefondaki eski deste için "Varsayılana dön" gerekir.
- **2026-12-04: v1.1.0 tam özellik seti (K-026)**: Kullanıcı kapsamlı inceleme istedi ve beş paketin tamamını seçti.
  - **Hata düzeltmeleri**: `HelperHub.Describe` `volume get` hatası ve salt okunur sorguların `LastAction`'ı kirletmemesi; `/api/firewall` artık hem StudioHub (4466) hem OBS (4455) portunu açar; `obsClient.showNotification` tuşu kilitlemez ve üst üste bildirimde eski temizleyiciyi iptal eder; `removePage` `autoSfxPageId`'yi de temizler; `PageSheet`'te sekme simgesi seçici; `sync.ts` düzenleme sırasında uzaktan `deckChanged` ezmesini erteler.
  - **OBS cilası**: `volumeStep` (±dB), `monitor` (kulaklık monitörleme), `profile`, `sceneCollection`, `screenshot` (`GetRecordDirectory` + `SaveSourceScreenshot`), `notify.prompt` ("Basınca yazı sor").
  - **Çoklu profil & hazır desteler**: `useDeck` artık profil kütüphanesi tutar (`deckpad.profiles.v2`, v1'den otomatik taşınır); `deck/presets.ts` (Yayın, Ders ve Sunum, Oyun ve Kayıt); `SettingsSheet`'ten tek dokunuşla profil geçişi ve hazır deste ekleme.
  - **Akıllı tuşlar**: `deck/widgets.ts` (geri sayım, kronometre, sayaç — OBS metin kaynağına canlı yazabilir, uzun basış sıfırlar); `DeckButton.longPressActions` (kısa/uzun basış çift eylemi); `transferButton` (butonu başka sayfaya taşıma).
  - **Gelişmiş PC kontrolü (StudioHub)**: `focus` (pencereye odaklan + açık pencere seçicisi), `appAudio` (WASAPI uygulama bazlı Windows ses mikseri + Mikser sayfasında OBS'in altında), dışarıdan değişen Windows sesini `volumeChanged` ile telefonlara anlık itme, HTTP `/discover` + SHA-256 parmak izi ile otomatik LAN keşfi (`app/src/hub/discover.ts`, ConnectSheet › "Ağda bul").
  - **CI & sürüm**: `.github/workflows/ci.yml`, sürümler `1.1.0`, belge kaymaları giderildi. 50/50 DeckPad testi, 48/48 StudioHub testi, WPF + DevServer 0 uyarı, `export:panel` geçti.
- K-021 (canlı otomatik sayfalar) `1d8f384`'te commit edildi.
- **Depo herkese açık** (K-019): `MihrimatriX/deckpad`. Sürüm `v1.0.0` Releases'ta: `StudioHub.exe` (tek dosya) ve `DeckPad.apk`. İndirme sayfası GitHub Pages: https://mihrimatrix.github.io/deckpad/ (`main` › `/docs`). Bağlantılar `releases/latest/download/<ad>` biçiminde; yeni sürümde aynı adlarla yükle.
- Commit yazarı `28717150+MihrimatriX@users.noreply.github.com` (yalnız bu depoda `git config`). İlk commit de buna yeniden yazıldı (`48923a0` → `59760de`, force-push).
- 2026-10-29'da yapılanlar:
  - StudioHub tek dosya: arayüz, panel ve betik exe'ye gömülü, açılışta `%LOCALAPPDATA%\StudioHub\web`'e çıkarılır (K-019).
  - Yönetim arayüzü sadeleşti (K-020): büyük QR + "DeckPad'i aç, kodu okut", tek satır OBS durumu (`obsSummary`), bağlı cihazlar; geri kalanı "Gelişmiş" altında.
  - QR kırpılıyordu (SVG'de viewBox yok) → düzeltildi. QR ve durum OBS şifresini OBS'in kendi ayarından okur (`HubHost.CurrentObsPassword`).
  - Release APK'da QR çözücü kurulamıyordu (R8 full mode) → `app.json` `extraProguardRules`; logcat'te hata kayboldu (`lessons.md`).
  - Yeni APK telefona (Huawei SNE-LX1) kuruldu ve açıldı; StudioHub yeni exe ile `C:\Apps\StudioHub`'dan çalışıyor (klasör kaybolmuştu, yeniden kondu).
- **2026-11-15: otomatik sayfalar OBS'i izliyor (K-021).** Kullanıcı: "OBS'i ve bilgisayarımı telefonumdan verimli ve kullanışlı şekilde kullanabileceğim bir hale getirmek istiyorum, kullanımı da oldukça kolay olmalı."
  - Sahneler ve Ses efektleri sayfaları tek seferlik dolmak yerine OBS'i izleyecek: `autoScenesPageId`/`autoSfxPageId` artık silinmiyor; `App.tsx` › `syncAutoPage` bağlanınca ve sahne/kaynak listesi değişince çağrılır, değişikliği `applyRemote` ile yazar (geri alma geçmişine girmez).
  - Eşitleme kuralı `ops.ts` › `syncAutoButtons`: yalnız eksikleri ekle, tuş silme. Kural kullanıcıya bırakılmıştı (öğrenme kipi); kullanıcı yazmadan "dene" deyince en zararsız kural yazıldı. "Ayna" isterse 3 satırlık değişiklik; kullanıcıya soruldu, yanıt bekleniyor.
  - 26/26 test, tsc temiz, `export:panel` yapıldı. Sahte OBS + StudioHub'ın sunduğu yeni web paketinde canlı ekleme görüldü (`progress.md`); gerçek OBS'te ve telefonda görülmedi.
  - `app/node_modules` yoktu, `npm ci` ile kuruldu; npm 12 `esbuild`'in postinstall betiğini engelledi, testler yine çalışıyor.
  - Bu bilgisayarda güvenlik duvarı (salt okunur bakıldı): Wi‑Fi "Ortak" profilde; "OBS Studio" (obs64.exe) ve "StudioHub (TCP)" 4466 gelen izinleri var; eski "StudioHub (UDP)" kuralı (9000, 9100, 4467) duruyor.
- **2026-11-15, bilgisayarın durumu** (kullanıcı: "şuanda telefonum bağlı ve obs'yi yeni yükledim. dene bakayım"):
  - Bilgisayar temizlenmişti: `C:\Apps\StudioHub`, `%APPDATA%\StudioHub` (ayarlar, eşleştirme kodu, `deck.json`) ve depodaki derleme çıktıları yoktu. `kur.ps1` ile StudioHub yeniden kuruldu ve çalışıyor. **Eşleştirme kodu yeni**: telefonda eski eşleşme varsa QR yeniden okutulmalı.
  - **OBS programı kurulu değil**: `C:\Program Files\OBS-Studio` içinde yalnız `core\` (eklenti DLL'leri) var, `obs64.exe`, kaldırma kaydı ve kısayol yok. `OBS-Studio-33.0.1-Windows-x64-Installer.exe` İndirilenler'de (2026-11-15 20:11, imza geçerli), çalıştırılmamış. Ayarlar `%APPDATA%\obs-studio`'da duruyor (son çalışan sürüm 33.0.1, 2026-11-06); sahne koleksiyonu `Untitled` sıfırlanmış, tek sahne "Scene".
  - "OBS'i hazırla" OBS yokken çalıştırıldı (API'den): WebSocket 4455, panel, betik `Untitled` koleksiyonuna eklendi.
  - 23:08'de kullanıcı OBS 33.0.1'i kurup açtı: WebSocket ve `deckpad.lua` yüklendi. Sahne koleksiyonunda hâlâ tek sahne ("Scene") var; "Önerilen sahneleri oluştur" ve "Ses efektlerini ekle" düğmelerine basılmadı. Günlüğe göre betiğin eklediği `Bildirim` kaynağı 23:09'da sahneden kaldırılmış (betikte silme yok; OBS yeniden açılınca geri gelir).
  - StudioHub 23:10'da kapalı bulundu (çökme kaydı yok), yeniden açıldı. OBS ondan önce açıldığı için OBS içindeki DeckPad paneli bağlı cihazlarda yok; masaüstü paneli bağlı. Gerçek OBS'te canlı eşitleme görüldü (`progress.md`).
  - Telefon artık **Samsung Galaxy S22** ("AFU S22", seri `R5CT70BASSN`), önceki Huawei SNE-LX1 değil; DeckPad kurulu mu bilinmiyor. adb'de hâlâ `unauthorized`: kullanıcı "yaptım" dedi ama onaylanan büyük olasılıkla dosya erişimi (MTP) penceresi; "USB hata ayıklamasına izin ver" penceresi onaylanmamış.
  - APK derlendi (canlı eşitleme içinde): `C:\Apps\StudioHub\DeckPad.apk`, 35,5 MB, 22:41. adb ile kurulamadı; MTP üzerinden telefonun dahili depolamasının köküne `DeckPad.apk` olarak kopyalandı (boyut doğrulandı). Kullanıcı ya dosyaya dokunup kuracak ya da adb iznini verecek (`adb -d install -r C:\Apps\StudioHub\DeckPad.apk`).

## Sıradaki adımlar

1. **Kalan gerçek cihaz doğrulaması** (`progress.md` › Doğrulanmayan): kullanıcıya hangilerini denediğini sor, denenenleri listeden düş; Galaxy S22'de QR okutma, mikser (OBS + WASAPI uygulama sesleri), pencere odaklama, geri sayım/sayaç ve "Ağda bul" akışını dene.
2. ExpoModulesV2 "does not implement Enumerable" uyarısı (release, R8): hangi modül olduğu `mapping.txt`'ten bulunmalı; şimdilik görünür etkisi yok.
3. Karar bekleyen: otomasyon/tetikleyiciler (kuralı hangi cihaz çalıştıracak?), YouTube sohbeti (API anahtarı/OAuth), yayın geçmişi.
4. İsteğe bağlı: APK için kalıcı imza anahtarı (şu an şablonun herkese açık hata ayıklama anahtarı; geçince eski kurulumun bir kez kaldırılması gerekir, anahtar GitHub Secrets'ta durmalı).

## Açık sorular

- Kullanıcının bilgisayarındaki eski CamLink eklentisi (`%ProgramData%\obs-studio\plugins\camlink`) ve "StudioHub (UDP)" kuralı kaldırılsın mı? Yönetici izni gerekir; K-022'den sonra StudioHub bunlara dokunmaz.

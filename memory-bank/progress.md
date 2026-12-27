# İlerleme

**Son güncelleme**: 2026-12-27

## Sürüm geçmişi

| Sürüm | Ne geldi |
|---|---|
| v1 | DeckPad: OBS'e doğrudan bağlanan düzenlenebilir tuş ızgarası, makrolar, sahne/kaynak/filtre/ses/medya eylemleri, sahte OBS'e karşı testler. Koyu mavi düz tasarım. |
| v2 | "Fiziksel tuş" yeniden tasarımı; StudioHub (bilgisayar eylemleri, OBS'siz webcam, masaüstü/OBS paneli, OBS'i hazırla, QR eşleştirme, duyuru); 7 bilgisayar eylemi; Bilgisayar sayfası; düzen eşitleme; panel modu; OBS kurulum betiği; Ses efektleri sayfasının OBS'ten dolması. |
| depo (2026-10-24) | GitHub'a taşındı; FFmpeg indirme betikleri, `export:panel`, birleşik hafıza bankası, README'ler. Davranış değişikliği yok. |
| webcam ayrımı (2026-10-26) | Webcam deckpad'den çıktı (K-016): FFmpeg, sanal kamera sürücüsü, CamLink eklentisi kopyası, SRT ayarları, UDP duyurusu, QR'daki `srt`/`webcam`, betikteki telefon kamerası. Betik `deckpad.lua`. `scripts/hazirla.*` yerine tek komut `scripts/kur.ps1` (K-017). |
| bildirim (2026-10-27) | "Ekrana yazı göster" eylemi ve betiğin her sahneye eklediği boş `Bildirim` metni (K-018); ilk açılışta doğrudan QR kamerası, QR okununca bağlantı ekranı kapanır; `kur.ps1` Run anahtarı yazmaz, yalnız arm64 derler. |
| v1.0.0 (2026-10-29) | Depo açık; Releases (`StudioHub.exe`, `DeckPad.apk`) ve GitHub Pages indirme sayfası (K-019). StudioHub tek dosya (içerik gömülü). Sade yönetim arayüzü (K-020); QR kırpılması ve OBS şifresi düzeltmeleri; release APK'da QR çözücü (R8) düzeltmesi. |
| canlı otomatik sayfalar (2026-11-15) | Sahneler ve Ses efektleri sayfaları OBS'i izler (K-021): bağlıyken OBS'e eklenen sahne ya da efekt yeniden bağlanmadan tuş olur; doldurma geri alma geçmişine girmez. |
| camlink ayrımı (2026-11-26) | camlink'le her bağ koptu (K-022): `contracts.md` yalnız bu depo; eski `deckpad-camlink.lua` taşıma kodu silindi. Davranış değişikliği yok. |
| günlük pürüzler (2026-11-26) | Bilgisayar ses tuşları Windows düzeyini gösterir (`volume get`); dikey telefonda tuşlar uzar, durum ekranı iki satıra çıkar ve yayındaki sahneyi gösterir; tanınmayan QR'da ne yapılacağı yazar; QR dinlenen portu taşır. |
| mikser (2026-11-26) | Mikser sayfası (K-023): OBS ses kaynakları için sustur + kaydırıcı + dB; varsayılan destede ve "Mikser ekle" ile. |
| sade arayüz (2026-12-04) | K-025: beş sabit simgeli sekme, 8 tuşlu Ana sayfa, sayfa tuşları kalktı, sade durum ekranı + sorun uyarıları, "Yayına al" yalnız stüdyo modunda, basılı tutarken dolan tuş, mikserde Türkçe adlar. |
| v1.1.0 özellik paketi (2026-12-04) | K-026: 6 hata düzeltmesi, ±dB/monitör/profil/koleksiyon/ekran görüntüsü/anlık bildirim, çoklu profil + 3 hazır deste, geri sayım/kronometre/sayaç + çift eylem (kısa/uzun bas), WASAPI uygulama ses mikseri + pencere odaklama + canlı ses itme + HTTP LAN keşfi, GitHub Actions CI. |
| son hâl paketi (2026-12-27) | K-027: paketler ve güvenlik açıkları, Twitch sohbeti, ad değişikliğini izleyen tuşlar, silinen tuşun geri gelmemesi, cihazlar arası profil koruması, panelde çalışmayan silme onayı, pencere odaklama, CI'da gerçek Windows testi ve sürüm derlemesi. |
| bağlantı ve eşitleme (2026-12-27) | K-028: kopunca takılı kalan tuş ve bağlanma, OBS ve StudioHub için canlılık denetimi, bağlantı yokken yapılan düzenlemenin korunması, profil adını değiştirme. Testler geçti, telefonda denenmedi. |

## Doğrulanan

**DeckPad**
- 64 otomatik test (2026-12-27); tsc temiz; `export:panel` temiz.
- Web derlemesi gerçek OBS 30.0.2 (Linux, Xvfb) ve StudioHub DevServer'a bağlı çalıştı: sahne/efekt sayfaları doldu, bilgisayar tuşları StudioHub'a ulaştı (slayt, ses, Win+Shift+S), ses efekti tuşu OBS'te medyayı baştan çaldı, düzen bilgisayara eşitlendi.
- APK derlendi; v2 imzası ve Hermes paketindeki yeni kod doğrulandı.
- 2026-10-26, kullanıcının Windows 11'i: `npm ci`, tsc temiz, 24/24 test, `export:panel`.
- 2026-10-26: Expo Go 58.0.5 içinde Android 17 emülatöründe (x86_64, WHPX) açıldı; Bağlantı ekranı doğru çizildi. OBS'e bağlanma henüz denenmedi.
- 2026-10-26, webcam ayrımından sonra: 24/24 test (eski biçimli QR'ın hâlâ okunduğu dahil), tsc temiz, `export:panel`. Masaüstü paneli gerçek WebView2'de tuşlarıyla çizildi.
- 2026-10-27: `kur.ps1 -Apk` baştan sona çalıştı: panel, StudioHub `C:AppsStudioHub`, APK (arm64, ilk derleme 27 dk, sonraki 9 dk) ve `adb install` ile gerçek telefona (Huawei SNE-LX1, Android 10) kurulum "Success". Uygulamanın telefonda açılışı ve QR ile bağlanma henüz görülmedi.
- 2026-10-27, gerçek OBS 32.2.2 içindeki DeckPad paneli: Bildirim tuşuna basınca "Merhaba!" önizlemede altta göründü, 5 sn sonra silindi.
- 2026-10-29: 25/25 test, tsc temiz. Release APK (arm64, 33,9 MB, prebuild dahil ~9 dk artımlı / ~21 dk baştan) gerçek telefona kuruldu ve **açıldı**: QR ekranı, Android kamera izni, canlı kamera önizlemesi; logcat'te FATAL ve JS hatası yok.
  İlk derlemede `Failed to initialize BarcodeAnalyzer` (R8, `lessons.md`); keep kuralından sonra 0, `barhopper ... created successfully`. **Gerçek bir QR'ın okunup bağlanması henüz görülmedi.**
- 2026-10-29: `v1.0.0` Release'inin `latest/download` bağlantıları 200 ve yereldeki dosyalarla aynı boyutta; Pages (`/docs`) derlendi, https://mihrimatrix.github.io/deckpad/ 200. Sayfa Playwright'ta 1280/375 px, açık/koyu temada denetlendi; sayfadaki APK QR'ı zxing ile çözüldü (telefon kamerasıyla denenmedi).
- 2026-11-15, canlı otomatik sayfalar (K-021): 26/26 test, tsc temiz. StudioHub'ın sunduğu yeni web paketi (`/`, mod'suz) Playwright'ta sahte OBS'e elle bağlandı: Sahneler (Başlıyoruz, Kamera, Oyun) ve Ses efektleri (Alkış) doldu, "Ses Efektleri" sahnesi atlandı; bağlıyken eklenen sahne (`SceneListChanged`) ve efekt (`InputCreated`) yeniden bağlanmadan tuş oldu, `autoScenesPageId`/`autoSfxPageId` kayıtlı profilde kaldı. **Gerçek OBS'te ve telefonda henüz görülmedi.**
  Aynı kodla release APK derlendi (arm64, 35,5 MB; `app/android` baştan, prebuild + gradle 15 dk 43 sn; `package.json` değişmedi). Telefona kurulmadı: adb `unauthorized`.
- 2026-11-15, **gerçek OBS 33.0.1** (Windows) + StudioHub'ın WebView2 masaüstü paneli: panel OBS'e ve StudioHub'a bağlandı, Sahneler sayfası "Scene" ile doldu, deste `deck.json`'a yazıldı. WebSocket'ten `CreateScene` ile sahne eklenince OBS `SceneCreated` + `SceneListChanged` yolladı; panel 2,5 sn içinde tuşu ekleyip desteyi StudioHub'a gönderdi. `RemoveScene`'de de `SceneListChanged` geldi, tuş kaldı (K-021 sınırı). Deneme sahnesi ve tuşu geri alındı. **Telefonda henüz görülmedi; Ses efektleri sayfası gerçek OBS'te denenmedi.**
- 2026-11-26, günlük pürüzler: 31/31 test, tsc temiz, `export:panel`.
- 2026-11-26, mikser: 34/34 test (düzeylerin okunması, `SetInputVolume` ve olayla güncelleme, fader eğrisi, sayfa türünün içe aktarmada korunması).
- 2026-11-27, ses ölçerleri ve canlı görüntü (K-024): 39/39 test, tsc temiz, `export:panel`.
- 2026-12-04, sade arayüz (K-025): 43/43 test, tsc temiz, `export:panel`.
- 2026-12-04, v1.1.0 tam özellik paketi (K-026): **50/50 test** (kilitlenmeyen + çakışma iptalli + anlık soran bildirim; ±dB, monitörleme, profil, koleksiyon, ekran görüntüsü; çift eylem; geri sayım/kronometre/sayaç + OBS metin yazıcısı; `removePage` `autoSfxPageId`, `transferButton`, 3 hazır deste; `pcFocus`, `pcAppAudio`, `volumeChanged` push, SHA-256 LAN keşfi), tsc temiz, `export:panel` temiz. **Gerçek telefonda ve gerçek Windows'ta (WASAPI, pencere odaklama) henüz denenmedi.**
- 2026-12-27 (K-027): 58/58 test, tsc temiz, `npm audit` 0 (önce 11), expo-doctor 20/20, `export:panel`. Panel + DevServer + sahte OBS tarayıcıda: ad değişince tuş izledi, silinen tuş dönmedi, ikinci cihazın profili korundu, sohbet mesajı yayına gönderildi. Gerçek Twitch sunucusunda bağlantı ve kanala katılma (ham protokol) görüldü; **uygulama gerçek sohbet mesajıyla denenmedi**.

**StudioHub**
- 2026-12-27, GitHub Actions `windows-latest`: `WindowsPc` arka plandaki pencereyi öne getirdi ve içine metin yazdı; `release.yml` `StudioHub.exe` üretti. Ses testi "aygıt yok"u da kabul eder, WASAPI kanıtı değildir.
- xUnit testleri (**48/48**): KeyCombo, eşleştirme, eylem doğrulama (focus ve appAudio dahil), ayarlar, ini düzenleme, OBS yapılandırma (eski/yeni WebSocket), sunucu uçları (`/discover` dahil), Host denetimi, WS kimlik doğrulama ve kilit, `volume get` son eylem koruması, `volumeChanged` itme, güvenlik duvarında 4466+4455, düzen paylaşımı. WPF ve DevServer 0 uyarı.
- DevServer + gerçek OBS 30.0.2: "OBS'i hazırla" dosyaları OBS tarafından okundu (WebSocket açıldı, betik yüklendi).
- Yayın çıktısı PE32+ GUI; WPF projesi Linux'ta derleniyor.
- 2026-10-26..2026-11-15: Windows 11'de WPF + WebView2 kabuğu, tek dosya `StudioHub.exe` ve "OBS'i hazırla" gerçek OBS 32.2.2 ve 33.0.1 ile doğrulandı.

**OBS betiği** (gerçek OBS 30.0.2, 32.2.2, 33.0.1)
- 5 önerilen sahne, ses efektleri + tüm sahnelere iç içe bağlama, slayt gösterisi; ikinci çalıştırmada çoğaltma yok; efektler açılışta durur, DeckPad'in RESTART'ıyla çalar; "Sonraki" slaytı değiştirir. OBS 32.2.2 ve 33.0.1'de yüklendi ve `Bildirim` kaynağını ekledi.

## Doğrulanmayan

- DeckPad gerçek telefonda: QR okutup bağlanma, dokunma/titreşim, arka plandan dönüş, LAN keşfi ("Ağda bul"). iOS. Emülatörde OBS/StudioHub bağlantısı.
- **2026-12-27 bağlantı ve eşitleme düzeltmeleri (K-028)**: `tsc` temiz, otomatik testler (6 yenisiyle 64) geçti (kullanıcı çalıştırdı). Telefonda ve gerçek OBS/StudioHub ile denenmedi. Bakılacaklar:
  - Tuşa basıldığı anda OBS'i ya da Wi‑Fi'ı kesmek: tuş hata verip serbest kalmalı, bağlantı kendiliğinden dönmeli.
  - Bilgisayarı uyutmak: 10–20 sn içinde "Bağlı" yazısı gitmeli, uyanınca bağlanmalı.
  - StudioHub kapalıyken düzenleyip bağlanmak: düzenleme bilgisayara gitmeli; bilgisayardaki de değiştiyse "(bu cihazdaki)" profili çıkmalı.
  - Ayarlar › Profiller › kalem ile ad değiştirmek.
- Release'teki exe ve APK'nın başka bir bilgisayarda/telefonda sıfırdan kurulumu (SmartScreen, bilinmeyen kaynak akışı).
- ExpoModulesV2 "does not implement Enumerable" (release/R8) uyarısının etkisi.
- StudioHub gerçek Windows'ta: tepsi, Core Audio, WASAPI uygulama sesleri (`IAudioSessionManager2`), PowerPoint COM, netsh/UAC akışı.
- Betikteki sahne/efekt/slayt düğmeleri OBS 32+'da.
- Canlı otomatik sayfa eşitlemesi telefonda; gerçek OBS'te sahne yeniden adlandırma ve gerçek OBS'te Ses efektleri sayfası.
- OBS, StudioHub kapalıyken açılırsa OBS içindeki DeckPad panelinin sonradan kendiliğinden bağlanıp bağlanmadığı.
- `kur.ps1`'in telefon takılı değilken uyarı verip StudioHub'ı yine açması (kod var, denenmedi).
- Ekran görüntüleri 2026-12-27'de sahte OBS ile yenilendi; `obs-eklenti-ve-betik.png` (CamLink kaynağı var), `deckpad-3-efektler.png` ve `deckpad-5-kisayol.png` hâlâ eski.

## Bilinen sorunlar ve sınırlar

- Sayaç ve kronometre yalnız bellekte: uygulama kapanınca sıfırlanır.
- "Ağda bul" yalnız son bilinen adresin /24 ağını tarar ve elle başlatılır.
- `app/README.md` v1.1 özelliklerini (profiller, hazır desteler, geri sayım/sayaç, uzun basış eylemi, pencere odaklama, uygulama sesleri, "Ağda bul") anlatmıyor.
- Dikey ekranda tuşlar en çok 1,4 kat uzar; az tuşlu sayfalarda üstte/altta yine boşluk kalır.
- İki cihaz aynı anda otomatik sayfa doldurursa ya da düzenlerse son yazan kazanır (düzenleme modundayken gelen uzak değişiklik artık düzenleme bitene dek ertelenir).
- Otomatik sayfada OBS'te silinen sahnenin tuşu kalır (elle silinir). DeckPad bağlı değilken değişen ad izlenemez: eski tuş kalır, yenisi eklenir (K-027).
- Yönetici olarak çalışan pencerelere tuş gönderilemez ve odaklanılamaz (UIPI).
- Güvenlik duvarı durumu netsh ile 2 dk önbellekli; ilk sorguda "yok" görünebilir.
- Eski kurulumlarda `%ProgramFiles%\StudioHub\driver` ve `%ProgramData%\obs-studio\plugins\camlink` kalabilir; StudioHub bunlara dokunmaz.
- APK'lar Expo şablonunun `debug.keystore`'uyla imzalı (SHA-256 `fac61745…3b9c`; v1.0.0'da ve şablonda aynı, 2026-12-27'de karşılaştırıldı). Anahtar her makinede aynı olduğundan imza güncellemeyi engellemez; ama herkese açık olduğundan APK yalnız Releases'tan indirilmeli.
- Eski `kur.ps1` kurulumundan kalan `hub`, `panel`, `obs` klasörleri artık okunmuyor ama silinmiyor.
- APK yalnız arm64-v8a; 32-bit ARM ve x86_64 emülatörde çalışmaz (`-PreactNativeArchitectures` ile değiştirilebilir).

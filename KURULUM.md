# Caretta Digital Twin — Türkçe Kurulum ve Kullanım Kılavuzu

**Kıyı Işık Simülasyonu ve Doğrulama Platformu · Sürüm 1.0**

Bu klasör, TÜBİTAK projesi “Kıyı Işık Kontrastının Web Tabanlı Simülasyon ve Fiziksel Modelle Karşılaştırılması” kapsamında geliştirilen web tabanlı dijital ikiz yazılımının kaynak kodlarını ve Arduino sensör kodunu içerir.

---

## 1. Sistem gereksinimleri

| Bileşen | Gereksinim |
|---|---|
| İşletim sistemi | Windows 10/11, macOS, Linux veya Chromebook |
| Tarayıcı | Google Chrome 89+ veya Microsoft Edge 89+ (Arduino canlı bağlantısı için gerekli). Firefox/Safari'de canlı bağlantı dışındaki tüm özellikler çalışır. |
| İnternet | Gerekmez. Uygulama tamamen çevrimdışı çalışır. |
| Ek yazılım | Gerekmez. (İsteğe bağlı: Python 3 — yerel sunucu için) |
| Donanım (fiziksel deney) | Arduino Uno, 2 × BH1750 ışık sensörü, jumper kablolar, USB kablosu |

## 2. Klasör yapısı

```
caretta-digital-twin/
├── index.html                  ← Uygulamanın ana sayfası (bunu açın)
├── css/style.css               ← Görsel tasarım
├── js/model.js                 ← Fiziksel ışık modeli, istatistik, kalibrasyon
├── js/charts.js                ← Grafik çizim modülü (harici kütüphane yok)
├── js/serial.js                ← Arduino Web Serial bağlantısı
├── js/app.js                   ← Arayüz ve uygulama mantığı
├── data/olcum_sablonu.csv      ← Boş ölçüm şablonu (D1–D9 × 3 tekrar)
├── arduino/caretta_sensor/     ← Arduino sensör ve kalibrasyon kodu (Ek 3)
├── baslat_windows.bat          ← Windows için tek tık başlatıcı
├── baslat_mac_linux.sh         ← macOS/Linux için başlatıcı
├── KURULUM.md                  ← Bu dosya
└── LICENSE                     ← MIT açık kaynak lisansı
```

## 3. Uygulamayı çalıştırma

### Yöntem A — En kolay (çift tıklama)
1. Zip dosyasını bir klasöre çıkarın (sağ tık → **Tümünü ayıkla**).
2. `caretta-digital-twin` klasöründeki **`index.html`** dosyasına çift tıklayın.
3. Uygulama varsayılan tarayıcıda açılır. Chrome veya Edge önerilir.

### Yöntem B — Yerel sunucu ile (önerilen)
- **Windows:** `baslat_windows.bat` dosyasına çift tıklayın. Python yüklüyse `http://localhost:8000` adresinde açılır; değilse Yöntem A'ya geçer.
- **macOS / Linux:** Terminalde klasöre gidip `./baslat_mac_linux.sh` komutunu çalıştırın.
- Elle: klasörde `python -m http.server 8000` yazıp tarayıcıda `http://localhost:8000` adresini açın.

> Verileriniz tarayıcının yerel belleğinde (localStorage) otomatik saklanır. Başka bir bilgisayara taşımak için **Rapor → Proje dosyasını kaydet (.json)** kullanın.

## 4. Arduino sensör düzeneğinin kurulumu

### 4.1 Bağlantı şeması

| BH1750 pini | Deniz sensörü (S1) | Kara sensörü (S2) |
|---|---|---|
| VCC | 5V | 5V |
| GND | GND | GND |
| SDA | A4 | A4 |
| SCL | A5 | A5 |
| ADDR | **GND** (adres 0x23) | **5V** (adres 0x5C) |

İki sensör aynı I2C hattını paylaşır; ADDR pini farklı bağlandığı için ayrı adreslerle okunur.

### 4.2 Kodu yükleme
1. [Arduino IDE](https://www.arduino.cc/en/software)'yi kurun.
2. **Araçlar → Kütüphaneleri Yönet** menüsünde **“BH1750” (Christopher Laws)** kütüphanesini kurun.
3. `arduino/caretta_sensor/caretta_sensor.ino` dosyasını açın.
4. **Araçlar → Kart: Arduino Uno** ve doğru **Port**'u seçin, **Yükle** düğmesine basın.
5. Seri Monitör'ü (9600 baud) açın; `DATA,12.40,3.10` biçiminde satırlar görmelisiniz.

### 4.3 Sensör kalibrasyonu (ölçümlerden önce bir kez)
1. **Karanlık ofset:** Tüm ışıklar kapalıyken Seri Monitör'e `z` yazıp gönderin.
2. **Kazanç:** İki sensörü ve referans luxmetreyi aynı noktaya koyun, luxmetre değerini okuyun ve örneğin `k120.5` gönderin.
3. Değerler Arduino'nun EEPROM belleğine kaydedilir; kart kapansa da silinmez. Sıfırlamak için `r` gönderin.

> **Önemli:** Web uygulamasına bağlanmadan önce Arduino IDE'nin Seri Monitör penceresini kapatın; port aynı anda tek programa açılabilir.

## 5. Adım adım kullanım

| Bölüm | Ne yapılır? |
|---|---|
| **Panel** | Genel durum: MAE, RMSE, MAPE, R², hata haritası. |
| **Simülasyon** | Ay ışığı açısı (θ) ve yapay ışık düzeyini kaydırıcıyla değiştirip kontrastı anlık izleyin. Yüzey yansıtıcılıkları ve kaynak şiddeti ayarlanabilir. |
| **Deney matrisi** | Fiziksel düzenekteki açı, ışık düzeyi ve geometri (cm) değerlerini girin. D1–D9 simülasyon çıktıları otomatik hesaplanır. |
| **Veri girişi** | Her koşul için tekrarlı lüks ölçümlerini (a) elle, (b) CSV ile veya (c) Arduino'dan canlı olarak girin. |
| **Doğrulama** | Tablo 1 (raporun Bulgular bölümündeki tabloyla aynı sütunlar), dört grafik ve araştırma sorularına otomatik yanıt taslağı. |
| **Kalibrasyon** | Fresnel speküler yansıma, LED yönlülüğü ve sensör kosinüs hatası katsayılarını ölçümlere uydurarak modeli iyileştirin. |
| **Rapor** | Yazdırılabilir rapor; PDF olarak kaydetme, CSV ve proje dosyası dışa aktarma. |
| **Yöntem** | Formüller, geometri şeması, varsayımlar ve sınırlılıklar. |

### Arduino'dan canlı ölçüm alma
1. **Veri girişi** sekmesinde **Arduino'ya bağlan** düğmesine basın, açılan pencereden kartın portunu seçin.
2. Fiziksel düzeneği ilgili koşula (ör. D4: θ=40°, Düzey 1) getirin; değerlerin kararlı hale gelmesini bekleyin.
3. **Kaydedilecek koşul** listesinden D4'ü seçin, **Tekrar olarak kaydet** düğmesine basın. Son 20 örneğin ortalaması bir tekrar olarak eklenir.
4. Her koşul için en az 3 tekrar alın.

### CSV ile toplu veri girişi
`data/olcum_sablonu.csv` dosyasını Excel'de doldurun ve **CSV içe aktar** ile yükleyin. Biçim: `kod,tekrar,E_deniz_lux,E_kara_lux` (ondalık ayırıcı nokta veya virgül olabilir; ayırıcı virgül, noktalı virgül veya sekme olabilir).

### Tablo 1'i Word raporuna aktarma
**Doğrulama → Tabloyu Word için kopyala** düğmesine basın ve Word belgesinde Tablo 1'in yerine yapıştırın.

## 6. Örnek veri hakkında

Uygulama ilk açıldığında proje şablonundaki Tablo 1'de yazan **fiziksel kontrast değerleri** örnek olarak yüklenir (yalnızca C değerleri; ham lüks verisi yoktur). Gerçek ölçümlerinizi girdiğinizde örnek değerler otomatik olarak kaldırılır. **Raporda yalnızca gerçek ölçüm verilerinizi kullanın.**

## 7. Sık karşılaşılan sorunlar

| Sorun | Çözüm |
|---|---|
| “Web Serial desteklenmiyor” uyarısı | Chrome veya Edge kullanın. |
| Port listesinde Arduino görünmüyor | USB kablosunu değiştirin (bazı kablolar yalnızca şarj içindir); Arduino IDE Seri Monitör'ünü kapatın; CH340 sürücüsünü kurun (klon kartlar için). |
| Sensör “BULUNAMADI” | SDA/SCL bağlantısını ve ADDR pinlerini kontrol edin. |
| Değerler 0 görünüyor | Karanlık ofset ışıklar açıkken alınmış olabilir: `r` ile sıfırlayıp `z`'yi karanlıkta tekrarlayın. |
| Veriler kayboldu | Tarayıcı verileri temizlenmiş olabilir. Düzenli olarak **Proje dosyasını kaydet** ile yedek alın. |

## 8. Lisans
MIT Lisansı — eğitim ve araştırma amaçlı serbestçe kullanılabilir, değiştirilebilir ve paylaşılabilir.

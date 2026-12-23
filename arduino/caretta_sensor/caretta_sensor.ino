/*
 * Caretta Digital Twin — Işık Sensörü Veri Okuma ve Kalibrasyon Kodu (Ek 3)
 * --------------------------------------------------------------------------
 * Donanım : Arduino Uno + 2 adet BH1750 dijital ışık sensörü (I2C)
 *   - S1 (DENİZ) : ADDR pini GND  -> I2C adresi 0x23
 *   - S2 (KARA)  : ADDR pini VCC  -> I2C adresi 0x5C
 *   - Bağlantı   : VCC->5V (modül 3.3/5V uyumlu), GND->GND, SDA->A4, SCL->A5
 * Kütüphane : "BH1750" (Christopher Laws) — Arduino IDE > Kütüphane Yöneticisi
 *
 * Seri çıktı (9600 baud), Caretta web uygulaması ile uyumlu:
 *   DATA,<E_deniz_lux>,<E_kara_lux>
 *
 * Seri monitörden gönderilebilen komutlar:
 *   z  : Karanlık (sıfır) ofset kalibrasyonu — ışıklar kapalıyken gönderin
 *   k  : Referans luxmetre ile kazanç kalibrasyonu (ardından değeri girin, örn. k120.5)
 *   r  : Kalibrasyonu sıfırla
 *   p  : Ölçümü duraklat / devam ettir
 */
#include <Wire.h>
#include <BH1750.h>
#include <EEPROM.h>

BH1750 sensorDeniz(0x23);
BH1750 sensorKara(0x5C);

struct Kalibrasyon {
  float ofsetDeniz, ofsetKara;   // karanlık ofset (lx)
  float kazancDeniz, kazancKara; // referans luxmetreye göre çarpan
  uint16_t imza;
} kal;

const uint16_t IMZA = 0xCA77;
const unsigned long PERIYOT_MS = 250;   // 4 örnek/saniye
bool duraklat = false;

void kalibrasyonYukle() {
  EEPROM.get(0, kal);
  if (kal.imza != IMZA) { kal = {0, 0, 1, 1, IMZA}; }
}
void kalibrasyonKaydet() { kal.imza = IMZA; EEPROM.put(0, kal); }

float ortalamaOku(BH1750 &s, int n) {
  float t = 0;
  for (int i = 0; i < n; i++) { t += s.readLightLevel(); delay(130); }
  return t / n;
}

void setup() {
  Serial.begin(9600);
  Wire.begin();
  bool ok1 = sensorDeniz.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  bool ok2 = sensorKara.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  kalibrasyonYukle();
  Serial.println(F("# Caretta Digital Twin sensor v1.0"));
  Serial.print(F("# S1 deniz: ")); Serial.println(ok1 ? F("hazir") : F("BULUNAMADI"));
  Serial.print(F("# S2 kara : ")); Serial.println(ok2 ? F("hazir") : F("BULUNAMADI"));
  Serial.print(F("# ofset(d/k): ")); Serial.print(kal.ofsetDeniz); Serial.print('/'); Serial.println(kal.ofsetKara);
  Serial.print(F("# kazanc(d/k): ")); Serial.print(kal.kazancDeniz, 4); Serial.print('/'); Serial.println(kal.kazancKara, 4);
}

void komutIsle() {
  if (!Serial.available()) return;
  char c = Serial.read();
  if (c == 'z') {
    Serial.println(F("# Karanlik ofset olculuyor (isiklar kapali olmali)..."));
    kal.ofsetDeniz = ortalamaOku(sensorDeniz, 10);
    kal.ofsetKara  = ortalamaOku(sensorKara, 10);
    kalibrasyonKaydet();
    Serial.print(F("# Ofset kaydedildi: ")); Serial.print(kal.ofsetDeniz); Serial.print('/'); Serial.println(kal.ofsetKara);
  } else if (c == 'k') {
    float ref = Serial.parseFloat();          // referans luxmetre değeri (iki sensör aynı noktada)
    if (ref > 0) {
      float d = ortalamaOku(sensorDeniz, 10) - kal.ofsetDeniz;
      float k = ortalamaOku(sensorKara, 10) - kal.ofsetKara;
      if (d > 0) kal.kazancDeniz = ref / d;
      if (k > 0) kal.kazancKara  = ref / k;
      kalibrasyonKaydet();
      Serial.print(F("# Kazanc kaydedildi: ")); Serial.print(kal.kazancDeniz, 4); Serial.print('/'); Serial.println(kal.kazancKara, 4);
    }
  } else if (c == 'r') {
    kal = {0, 0, 1, 1, IMZA}; kalibrasyonKaydet(); Serial.println(F("# Kalibrasyon sifirlandi"));
  } else if (c == 'p') {
    duraklat = !duraklat; Serial.println(duraklat ? F("# Duraklatildi") : F("# Devam"));
  }
}

void loop() {
  komutIsle();
  static unsigned long son = 0;
  if (duraklat || millis() - son < PERIYOT_MS) return;
  son = millis();
  float d = (sensorDeniz.readLightLevel() - kal.ofsetDeniz) * kal.kazancDeniz;
  float k = (sensorKara.readLightLevel()  - kal.ofsetKara)  * kal.kazancKara;
  if (d < 0) d = 0;
  if (k < 0) k = 0;
  Serial.print(F("DATA,")); Serial.print(d, 2); Serial.print(','); Serial.println(k, 2);
}

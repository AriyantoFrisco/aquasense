// Contoh integrasi pengiriman saja; tambahkan ke sketch sensor existing.
// Arduino ESP32 core, WiFi + HTTPClient. Tidak berisi kode kalibrasi sensor.
#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <math.h>

const char* AQUA_URL = "http://192.168.1.10:3000/api/water-quality";
const char* AQUA_API_KEY = "YOUR_KEY";
// Untuk HTTPS Vercel: isi PEM trust anchor yang sesuai dan sinkronkan NTP
// (configTime) sebelum mengirim. Jangan menggunakan setInsecure().
const char* AQUA_ROOT_CA = "";

bool sendWaterReading(float temperature, float tds, float ec, float turbidity, float ph = NAN) {
  if (WiFi.status() != WL_CONNECTED) return false;
  if (!isfinite(temperature) || !isfinite(tds) || !isfinite(ec) || !isfinite(turbidity)) return false;
  if (temperature < -55 || temperature > 125 || tds < 0 || ec < 0 || turbidity < 0) return false;
  if (!isnan(ph) && (!isfinite(ph) || ph < 0 || ph > 14)) return false;
  WiFiClient plain;
  WiFiClientSecure secure;
  HTTPClient http;
  String url(AQUA_URL);
  if (url.startsWith("https://")) {
    if (strlen(AQUA_ROOT_CA) == 0) { Serial.println("Configure TLS root CA first"); return false; }
    secure.setCACert(AQUA_ROOT_CA);
    if (!http.begin(secure, url)) return false;
  } else if (url.startsWith("http://")) {
    if (!http.begin(plain, url)) return false;
  } else return false;
  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");
  if (strlen(AQUA_API_KEY)) http.addHeader("Authorization", String("Bearer ") + AQUA_API_KEY);
  String payload = String("{\"temperature\":") + String(temperature, 2)
    + ",\"tds\":" + String(tds, 2) + ",\"ec\":" + String(ec, 2)
    + ",\"turbidity\":" + String(turbidity, 2) + ",\"ph\":"
    + (isnan(ph) ? String("null") : String(ph, 2)) + "}";
  int code = http.POST(payload);
  Serial.printf("AquaSense HTTP: %d\n", code);
  if (code > 0) Serial.println(http.getString());
  http.end();
  return code == 201;
}
// Panggil dari loop existing tiap ~5000 ms menggunakan millis():
// sendWaterReading(temperatureC, tdsPpm, ecMicroSiemens, turbidityNtu);
// Nanti jika sensor pH ada: sendWaterReading(temperatureC, tdsPpm, ecMicroSiemens, turbidityNtu, ph);

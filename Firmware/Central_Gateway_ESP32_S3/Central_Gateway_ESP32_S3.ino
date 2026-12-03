#include <esp_now.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// --- CONFIGURAÇÕES DE REDE ---
const char* ssid = "Glauco";
const char* password = "glauco10";
const char* mqtt_server = "18.228.214.209"; // IP da sua AWS
const int mqtt_port = 1883;
const char* mqtt_user = "";
const char* mqtt_pass = "";

// --- CONFIGURAÇÕES DOS PINOS ---
#define LED_VERDE 5
#define LED_VERMELHO 4
#define SDA_PIN 8
#define SCL_PIN 9

// --- CONFIGURAÇÕES DO OLED ---
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);

WiFiClient espClient;
PubSubClient client(espClient);

typedef struct struct_mensagem {
    char id[20];
    float corrente;
    float potencia;
    float tensao;
    float temperatura;
} struct_mensagem;

struct_mensagem dadosRecebidos = { "AGUARDANDO", 0.0f, 0.0f, 0.0f, 0.0f };
volatile bool novoPacoteRecebido = false;
unsigned long tempoLedVerde = 0;

void mostrarStatusInicial(const char* linha1, const char* linha2) {
  display.clearDisplay();
  display.setTextWrap(false);
  display.setTextColor(SSD1306_WHITE);

  display.setTextSize(2);
  display.setCursor(0, 0);
  display.print("ECO-MON");

  display.drawFastHLine(0, 18, SCREEN_WIDTH, SSD1306_WHITE);

  display.setTextSize(1);
  display.setCursor(0, 26);
  display.print(linha1);

  display.setCursor(0, 40);
  display.print(linha2);

  display.display();
}

// Função para desenhar no OLED com layout organizado
void atualizarDisplay() {
  display.clearDisplay();
  display.setTextWrap(false);
  display.setTextColor(SSD1306_WHITE);

  // Linha 0..15: Título em tamanho 2
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.print("ECO-MON");

  // Status MQTT no canto superior direito (tamanho 1)
  display.setTextSize(1);
  display.setCursor(86, 4);
  display.print(client.connected() ? "MQTT:OK" : "MQTT:--");

  // Linha divisória
  display.drawFastHLine(0, 17, SCREEN_WIDTH, SSD1306_WHITE);

  // Bloco principal em tamanho 1 com posições verticais fixas (sem quebras inesperadas)
  display.setCursor(0, 22);
  display.print("ID: ");
  display.print(dadosRecebidos.id);

  // Potência em destaque (tamanho 2)
  display.setTextSize(2);
  display.setCursor(0, 33);
  display.print(dadosRecebidos.potencia, 0);
  display.print("W");

  // Corrente e Temperatura na base (tamanho 1)
  display.setTextSize(1);
  display.setCursor(0, 54);
  display.print("I:");
  display.print(dadosRecebidos.corrente, 2);
  display.print("A  T:");
  display.print(dadosRecebidos.temperatura, 1);
  display.print("C");

  display.display();
}

// Função para enviar os dados via MQTT
void enviarMQTT() {
  if (client.connected()) {
    String topico = "eco/" + String(dadosRecebidos.id) + "/medicao";

    String payload = "{\"device_id\":\"" + String(dadosRecebidos.id) +
                     "\",\"potencia_w\":" + String(dadosRecebidos.potencia, 2) +
                     ",\"corrente_a\":" + String(dadosRecebidos.corrente, 3) +
                     ",\"tensao_v\":" + String(dadosRecebidos.tensao, 1) +
                     ",\"temperatura_c\":" + String(dadosRecebidos.temperatura, 1) +
                     ",\"status\":\"OK\",\"timestamp\":" + String(millis()) + "}";

    client.publish(topico.c_str(), payload.c_str());
    Serial.println("MQTT Enviado: " + payload);
  }
}

// Callback ESP-NOW (mantido leve)
void OnDataRecv(const uint8_t * mac, const uint8_t *incomingData, int len) {
  if (len == sizeof(dadosRecebidos)) {
    memcpy(&dadosRecebidos, incomingData, sizeof(dadosRecebidos));
    dadosRecebidos.id[sizeof(dadosRecebidos.id) - 1] = '\0';
    novoPacoteRecebido = true;
  }
}

void reconnect() {
  while (!client.connected()) {
    Serial.print("Tentando conexão MQTT...");
    if (client.connect("ESP32Central", mqtt_user, mqtt_pass)) {
      Serial.println("Conectado!");
      digitalWrite(LED_VERMELHO, LOW);
    } else {
      Serial.print("Falhou, rc=");
      Serial.print(client.state());
      Serial.println(" Tentando novamente em 5s");
      digitalWrite(LED_VERMELHO, HIGH);
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(LED_VERDE, OUTPUT);
  pinMode(LED_VERMELHO, OUTPUT);
  digitalWrite(LED_VERDE, LOW);
  digitalWrite(LED_VERMELHO, HIGH);

  Wire.begin(SDA_PIN, SCL_PIN);
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("Falha no OLED"));
    for (;;);
  }

  mostrarStatusInicial("Wi-Fi...", "Conectando");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Conectado!");
  mostrarStatusInicial("Wi-Fi OK", "Iniciando ESP-NOW");

  if (esp_now_init() != ESP_OK) {
    Serial.println("Erro ao inicializar ESP-NOW");
    mostrarStatusInicial("Erro ESP-NOW", "Reinicie o no");
    return;
  }
  esp_now_register_recv_cb(esp_now_recv_cb_t(OnDataRecv));

  client.setServer(mqtt_server, mqtt_port);
  atualizarDisplay();
}

void loop() {
  if (!client.connected()) {
    reconnect();
  } else {
    digitalWrite(LED_VERMELHO, LOW);
  }
  client.loop();

  if (novoPacoteRecebido) {
    novoPacoteRecebido = false;
    digitalWrite(LED_VERDE, HIGH);
    tempoLedVerde = millis();
    atualizarDisplay();
    enviarMQTT();
  }

  if (digitalRead(LED_VERDE) == HIGH && (millis() - tempoLedVerde >= 120)) {
    digitalWrite(LED_VERDE, LOW);
  }
}

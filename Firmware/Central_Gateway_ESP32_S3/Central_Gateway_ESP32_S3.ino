#include <esp_now.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

// --- CONFIGURAÇÕES DE REDE (PREENCHA AQUI) ---
const char* ssid = "NOME_REDE_WIFI";
const char* password = "SENHA_REDE_WIFI";
const char* mqtt_server = "SEU_IP_AWS"; // IP da sua AWS
const int mqtt_port = 1883;
const char* mqtt_user = ""; // Deixe vazio se não tiver senha no Mosquitto
const char* mqtt_pass = ""; // Deixe vazio se não tiver senha

// --- CONFIGURAÇÕES DOS PINOS (COMO VOCÊ MONTOL) ---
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

// Estrutura que recebe os dados (deve ser idêntica à da WROOM-32)
typedef struct struct_mensagem {
    char id[20];
    float corrente;
    float potencia;
    float tensao;
    float temperatura;
} struct_mensagem;

struct_mensagem dadosRecebidos;

// Função chamada quando os dados chegam via ESP-NOW
void OnDataRecv(const uint8_t * mac, const uint8_t *incomingData, int len) {
  memcpy(&dadosRecebidos, incomingData, sizeof(dadosRecebidos));
  
  // Pisca o LED verde rapidamente quando recebe dados
  digitalWrite(LED_VERDE, HIGH);
  delay(100);
  digitalWrite(LED_VERDE, LOW);

  atualizarDisplay();
  enviarMQTT();
}

// Função para desenhar no OLED
void atualizarDisplay() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0,0);
  
  display.println("Eco-Monitor Central");
  display.println("-------------------");
  display.print("ID: "); display.println(dadosRecebidos.id);
  display.print("Temp: "); display.print(dadosRecebidos.temperatura); display.println(" C");
  display.print("Corrente: "); display.print(dadosRecebidos.corrente); display.println(" A");
  
  display.display();
}

// Função para enviar os dados via MQTT
void enviarMQTT() {
  if (client.connected()) {
    String topico = "eco/" + String(dadosRecebidos.id) + "/medicao";
    
    // Monta o JSON com a estrutura que o Node-RED espera
    String payload = "{\"device_id\":\"" + String(dadosRecebidos.id) + 
                     "\",\"potencia_w\":" + String(dadosRecebidos.potencia) + 
                     ",\"corrente_a\":" + String(dadosRecebidos.corrente) + 
                     ",\"tensao_v\":" + String(dadosRecebidos.tensao) + 
                     ",\"temperatura_c\":" + String(dadosRecebidos.temperatura) + 
                     ",\"status\":\"OK\",\"timestamp\":" + String(millis()) + "}";
    
    client.publish(topico.c_str(), payload.c_str());
    Serial.println("MQTT Enviado: " + payload);
  }
}

// Função para reconectar o MQTT se cair
void reconnect() {
  while (!client.connected()) {
    Serial.print("Tentando conexão MQTT...");
    if (client.connect("ESP32Central", mqtt_user, mqtt_pass)) {
      Serial.println("Conectado!");
      digitalWrite(LED_VERMELHO, LOW); // Apaga vermelho
    } else {
      Serial.print("Falhou, rc=");
      Serial.print(client.state());
      Serial.println(" Tentando novamente em 5s");
      digitalWrite(LED_VERMELHO, HIGH); // Acende vermelho
      delay(5000);
    }
  }
}

void setup() {
  Serial.begin(115200);

  // Inicializa os LEDs
  pinMode(LED_VERDE, OUTPUT);
  pinMode(LED_VERMELHO, OUTPUT);
  digitalWrite(LED_VERDE, LOW);
  digitalWrite(LED_VERMELHO, HIGH); // Começa com vermelho (não conectado)

  // Inicializa o OLED (I2C nos pinos 8 e 9)
  Wire.begin(SDA_PIN, SCL_PIN);
  if(!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("Falha no OLED"));
    for(;;);
  }
  display.clearDisplay();
  display.display();

  // Conecta ao Wi-Fi
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWi-Fi Conectado!");
  
  // Inicializa o ESP-NOW
  if (esp_now_init() != ESP_OK) {
    Serial.println("Erro ao inicializar ESP-NOW");
    return;
  }
  esp_now_register_recv_cb(esp_now_recv_cb_t(OnDataRecv));

  // Configura o MQTT
  client.setServer(mqtt_server, mqtt_port);
}

void loop() {
  if (!client.connected()) {
    reconnect();
  } else {
    digitalWrite(LED_VERMELHO, LOW); // Mantém vermelho apagado
  }
  client.loop();
}
#include <esp_now.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include "EmonLib.h" // Biblioteca para ler o sensor de corrente

// --- CONFIGURAÇÕES ---
#define PINO_CORRENTE 34
#define PINO_NTC 35
#define TENSAO_REDE 220.0 
#define ID_DISPOSITIVO "esp32_01" 

// Endereço MAC da ESP32-S3 (Central)
uint8_t enderecoCentral[] = {0x00, 0x00, 0x00, 0x00, 0x00, 0x00}; 

// Objeto para o sensor de corrente
EnergyMonitor emon1;

typedef struct struct_mensagem {
    char id[20];
    float corrente;
    float potencia;
    float tensao;
    float temperatura;
} struct_mensagem;

struct_mensagem dadosEnvio;

float lerTemperatura() {
  int leituraADC = analogRead(PINO_NTC);
  float tensao = leituraADC * (3.3 / 4095.0);
  float resistenciaNTC = (tensao * 10000.0) / (3.3 - tensao); // Corrigido o operador de subtração
  float tempKelvin = 1.0 / ((1.0 / (25.0 + 273.15)) + (1.0 / 3950.0) * log(resistenciaNTC / 10000.0));
  return tempKelvin - 273.15;
}

void OnDataSent(const uint8_t *mac_addr, esp_now_send_status_t status) {}

void setup() {
  Serial.begin(115200);
  
  // Configuração da atenuação do ADC para suportar a faixa completa do divisor de 1.65V (~3.3V)
  analogSetAttenuation(ADC_11db);
  pinMode(PINO_CORRENTE, INPUT);

  // 1. Inicializa o sensor de corrente (calibração para SCT-013-030 ajustada para 12 bits)
  emon1.current(PINO_CORRENTE, 19.0);
  
  // 2. Configura o Wi-Fi e o ESP-NOW
  WiFi.mode(WIFI_STA);
  
  // 3. Busca automática de canal (para funcionar em qualquer rede)
  int32_t n = WiFi.scanNetworks();
  int32_t canal = 1; // Padrão
  for (uint8_t i = 0; i < n; i++) {
    if (strcmp("SUA_REDE_WIFI", WiFi.SSID(i).c_str()) == 0) { // NOME DO SEU HOTSPOT
      canal = WiFi.channel(i);
      break;
    }
  }
  
  esp_wifi_set_promiscuous(true);
  esp_wifi_set_channel(canal, WIFI_SECOND_CHAN_NONE);
  esp_wifi_set_promiscuous(false);
  
  if (esp_now_init() != ESP_OK) {
    Serial.println("Erro ESP-NOW");
    return;
  }
  esp_now_register_send_cb(OnDataSent);

  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, enderecoCentral, 6);
  peerInfo.channel = canal;  
  peerInfo.encrypt = false;
  peerInfo.ifidx = WIFI_IF_STA; // CORREÇÃO: Define a interface STA para evitar o erro "Peer interface is invalid"
  
  if (esp_now_add_peer(&peerInfo) != ESP_OK) {
    Serial.println("Erro ao adicionar peer");
  }
}

void loop() {
  // 1. Lê a corrente real (RMS)
  double Irms = emon1.calcIrms(1480); 
  
  // Filtro de ruído (zera flutuações abaixo de 0.03A)
  if (Irms < 0.03) {
    Irms = 0.0;
  }
  
  // 2. Calcula a potência
  float potencia = Irms * TENSAO_REDE;
  
  // 3. Lê a temperatura
  float temperatura = lerTemperatura();

  // 4. Preenche e envia os dados
  strcpy(dadosEnvio.id, ID_DISPOSITIVO);
  dadosEnvio.corrente = Irms;
  dadosEnvio.potencia = potencia;
  dadosEnvio.tensao = TENSAO_REDE;
  dadosEnvio.temperatura = temperatura;

  esp_now_send(enderecoCentral, (uint8_t *) &dadosEnvio, sizeof(dadosEnvio));

  Serial.print("Corrente Real: "); Serial.print(Irms, 3); Serial.print(" A | ");
  Serial.print("Potencia: "); Serial.print(potencia); Serial.print(" W | ");
  Serial.print("Temp: "); Serial.print(temperatura); Serial.println(" C");

  delay(5000); 
}
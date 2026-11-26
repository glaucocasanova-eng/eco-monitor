#ifndef CONFIG_EXAMPLE_H
#define CONFIG_EXAMPLE_H

#include <stdint.h>

// Identificação e parâmetros elétricos (valores de exemplo)
#define ID_DISPOSITIVO "esp32_01"
#define TENSAO_REDE 220.0
#define LIMIAR_CORRENTE_MINIMA 0.03
#define CALIBRACAO_CORRENTE 19.0

// Pinos analógicos (ADC1) do ESP32 WROOM-32
#define PINO_CORRENTE 34
#define PINO_NTC 35

// Nome da rede Wi-Fi usada pela Central para sincronização de canal (exemplo)
static const char* WIFI_SSID_EXEMPLO = "SUA_REDE_WIFI";

// Endereço MAC da Central ESP32-S3 (exemplo — substituir pelo MAC real localmente)
static const uint8_t ENDERECO_CENTRAL_EXEMPLO[6] = {0x00, 0x00, 0x00, 0x00, 0x00, 0x00};

#endif
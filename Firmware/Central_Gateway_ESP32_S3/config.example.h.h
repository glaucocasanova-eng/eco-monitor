#ifndef CONFIG_EXAMPLE_H
#define CONFIG_EXAMPLE_H

// Configurações de rede Wi-Fi (exemplo — não colocar credenciais reais no Git)
static const char* WIFI_SSID_EXEMPLO = "NOME_REDE_WIFI";
static const char* WIFI_PASSWORD_EXEMPLO = "SENHA_REDE_WIFI";

// Configurações do broker MQTT (exemplo)
static const char* MQTT_SERVER_EXEMPLO = "SEU_IP_AWS";
static const int MQTT_PORT_EXEMPLO = 1883;
static const char* MQTT_USER_EXEMPLO = "";
static const char* MQTT_PASS_EXEMPLO = "";

// Pinos de LEDs e barramento I2C (OLED SSD1306) no ESP32-S3
#define LED_VERDE 5
#define LED_VERMELHO 4
#define SDA_PIN 8
#define SCL_PIN 9

#endif
# Eco-Monitor

Sistema IoT de baixo custo para monitoramento não invasivo de corrente elétrica eficaz (I_RMS), potência aparente estimada (W), projeção de custo financeiro (R$/h e R$/mês) e temperatura ambiente (°C) por ponto de tomada, com visualização local em display OLED e painel web em tempo real.

## Visão Geral da Arquitetura

O sistema é estruturado em três camadas desacopladas:

1. **Nó Sensor (`ESP32 WROOM-32`):** Acondicionado em caixa de passagem 4x4, realiza a leitura não invasiva de corrente via sensor **YHDC SCT-013-030 (30 A / 1 V)** acoplado internamente apenas ao condutor **Fase** que alimenta uma tomada fêmea externa, além da temperatura ambiente via termistor **NTC 10 kΩ** (β = 3950 K). No boot, executa varredura automática de canal Wi-Fi (`WiFi.scanNetworks()`) e envia a telemetria via **ESP-NOW** a cada `5.000 ms`.
2. **Central Gateway (`ESP32-S3`):** Alimentada via carregador 5 V e cabo USB-C, utiliza particionamento **FreeRTOS dual-core** (`PRO_CPU` para Wi-Fi/MQTT e `APP_CPU` para ESP-NOW, display **OLED I2C 0,96" SSD1306** e **LEDs** verde/vermelho de diagnóstico) para encaminhar os pacotes JSON ao broker MQTT sem conflitos de rádio.
3. **Nuvem e Dashboard Web:** Instância **AWS EC2 (Ubuntu)** executando **Eclipse Mosquitto (MQTT)** e **Node-RED** (acessado via túnel SSH e autenticação por hash), que valida a telemetria e grava no **Firebase Realtime Database** via **Firebase Admin SDK**. O painel web responsivo (**HTML5, CSS3, Bootstrap 5 e JavaScript**) exibe os indicadores em tempo real com autenticação via **Firebase Authentication**.

## Estrutura do Repositório

```text
eco-monitor/
├── README.md
├── .gitignore
├── Firmware/
│   ├── No_Sensor_ESP32_WROOM/
│   │   ├── No_Sensor_ESP32_WROOM.ino    # Leitura SCT-013-030 (1,65 V / EmonLib), NTC 10k, scan Wi-Fi e envio ESP-NOW
│   │   └── config.example.h             # Modelo de configuração (sem credenciais/MACs reais)
│   └── Central_Gateway_ESP32_S3/
│       ├── Central_Gateway_ESP32_S3.ino # FreeRTOS (Núcleo 0: Wi-Fi/MQTT; Núcleo 1: ESP-NOW, OLED SSD1306 e LEDs)
│       └── config.example.h             # Modelo de configuração (sem credenciais/MACs reais)
├── NodeRed/
│   └── flows_eco_monitor.json           # Fluxo MQTT (Mosquitto AWS EC2) -> validação -> Firebase Realtime Database
├── Hardware/
│   ├── ESPECIFICACOES_TECNICAS.md       # Especificações elétricas, calibração e parâmetros do hardware
│   └── diagramas/
│       ├── montagem_caixa_4x4.png       # Montagem física do Nó Sensor em caixa 4x4 (SCT-013-030 + tomada fêmea)
│       ├── ligacao_no_sensor_wroom.png  # Esquema do ESP32 WROOM-32 (offset 1,65 V, 10k/10k + 10uF, NTC 10k)
│       └── ligacao_central_s3.png       # Esquema da Central ESP32-S3 (USB-C 5V, OLED SSD1306, LEDs verde/vermelho)
├── Dashboard/
│   ├── index.html
│   ├── login.html
│   ├── CSS/
│   │   └── style.css
│   ├── JS/
│   │   ├── app.js
│   │   ├── dispositivos.js
│   │   ├── leituras.js
│   │   └── sobre.js
│   ├── Paginas/
│   │   ├── dispositivos.html
│   │   ├── leituras.html
│   │   └── sobre.html
│   └── Imagens/
└── Documentacao/
    ├── Manual_de_Uso.pdf
    ├── Relatorio_Tecnico.pdf
    └── Documentacao_Tecnica.pdf 
```


## Principais Especificações Técnicas

* **Condicionamento Analógico:** Divisor resistivo de 10 kΩ / 10 kΩ com capacitor de desacoplamento de 10 µF gerando offset DC de 1,65 V no `GPIO 34` (`ADC1`), com fator de calibração `19.0` na `EmonLib` e limiar de zona morta em 0,03 A (aprox. 6,6 W em 220 V).
* **Medição Térmica:** Termistor NTC 10 kΩ (β = 3950 K) com divisor de 10 kΩ no `GPIO 35` (`ADC1`).
* **Alimentação:** Fonte isolada AC-DC **HLK-PM01** (100–240 V AC -> 5 V DC) no Nó Sensor; fonte 5 V via cabo **USB-C** na Central Gateway.
* **Comunicação e Latência:** Cadência fixa de 5 segundos com latência ponta a ponta inferior a 5 segundos em rede Wi-Fi de 2,4 GHz.

## Configuração Local e Segurança

Por motivos de segurança, credenciais de rede Wi-Fi, endereços MAC reais, endereços de servidor e chaves privadas **não são versionados** neste repositório:

1. Copie `config.example.h` para `config.h` dentro de cada pasta em `Firmware/` e preencha seus parâmetros locais (`config.h` é ignorado automaticamente pelo `.gitignore`).
2. Na Arduino IDE com pacote **ESP32 (Espressif / ESP-IDF v3)**, instale as bibliotecas `EmonLib`, `PubSubClient` e `Adafruit_SSD1306`, selecione a placa correspondente (`ESP32 Dev Module` ou `ESP32S3 Dev Module`) e grave o firmware.
3. Importe `NodeRed/flows_eco_monitor.json` na sua instância Node-RED protegida por túnel SSH e configure suas credenciais locais do broker MQTT e do **Firebase Admin SDK**.
4. Para executar o painel web em `Dashboard/` localmente, utilize um servidor HTTP local (como o **Live Server** no VS Code).

## Documentação Completa

Os documentos finais do projeto estão disponíveis na pasta `Documentacao/`:

* **Manual de Uso (`Manual_de_Uso.pdf`):** Instruções de instalação, pareamento automático, operação, interpretação dos LEDs/OLED e resolução de problemas.
* **Relatório Técnico (`Relatorio_Tecnico.pdf`):** Contexto, requisitos, metodologia de testes, resultados validados, limitações e trabalhos futuros.
* **Documentação Técnica (`Documentacao_Tecnica.pdf`):** Lista de materiais, tabelas de pinagem, diagramas elétricos, protocolo JSON e infraestrutura em nuvem.

## Autor e Contexto Acadêmico

**Autor:** Glauco Roberto Casanova  
Projeto desenvolvido para conclusão da Pós-Graduação (Especialização) em Internet das Coisas (IoT) no **Instituto Federal de São Paulo (IFSP) — Câmpus Catanduva**.

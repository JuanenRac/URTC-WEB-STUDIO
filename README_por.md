<!-- =============================================================================
URTC-WEB-STUDIO
Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
GPL-3.0-or-later - see LICENSE
============================================================================= -->

<p align="center">
  <img src="images/URTC_WEB_STUDIO_BANNER.svg" alt="Logótipo do URTC Web Studio" width="100%">
</p>

# URTC Web Studio

<p align="center">
  <a href="README.md">🇺🇸 English</a> |
  <a href="README_spa.md">🇪🇸 Español</a> |
  <a href="README_fra.md">🇫🇷 Français</a> |
  <a href="README_ita.md">🇮🇹 Italiano</a> |
  <a href="README_deu.md">🇩🇪 Deutsch</a> |
  <a href="README_zho.md">🇨🇳 简体中文</a> |
  <a href="README_jpn.md">🇯🇵 日本語</a> |
  🇵🇹 <b>Português</b>
</p>

### Os principais fluxos do flasher e do tester do URTC num separador do navegador, com um adaptador USB-CAN e Web Serial

<p align="center">
  <img src="https://img.shields.io/badge/License-GPL%203.0--or--later-blue.svg" alt="GPL 3.0 or later">
  <img src="https://img.shields.io/badge/Tests-1955-2ea44f.svg" alt="Tests">
  <img src="https://img.shields.io/badge/Framework-React-61DAFB.svg" alt="React">
  <img src="https://img.shields.io/badge/API-Web%20Serial-green.svg" alt="Web Serial">
  <img src="https://img.shields.io/badge/Tool-Vite-646CFF.svg" alt="Vite">
</p>

---

**Ponto de honestidade: o que realmente funciona hoje:** `npm test` (Vitest) cobre a lógica pura: a análise SLCAN, a correspondência pedido/resposta, as verificações de imagem de firmware e de manifesto, os limites das ferramentas, as confirmações, as regras que separam o simulador do barramento real, a exportação de traços e os oito idiomas da interface. Os ecrãs e o próprio transporte Web Serial não têm testes unitários (as verificações de ponta a ponta no fim deste parágrafo conduzem-nos perante uma placa modelada), e nada disto foi executado contra uma placa URTC real neste ambiente (aqui não há um adaptador USB-CAN com que testar): o Flasher Studio, o Tester Studio e o Analisador de Protocolo CAN Bus são código real verificado apenas por esses testes, pela verificação de tipos (`npm run lint`) e pela revisão do código. Control/OLED/Specs-BOM/Thermal IR Inspection são separadores de sandbox declarados abertamente como tal, sem qualquer tráfego CAN. Consulte o `CHANGELOG.md` para ver exatamente o que foi entregue até agora. `npm run test:e2e` abre ainda a página compilada num navegador real (Playwright) perante uma placa modelada: é assim que se verificam a cópia sem rede, o histórico dos contadores térmicos e a sessão guardada.

---

> **Estado de segurança (safety e security):** este ecossistema não é um sistema de segurança certificado e ainda não existe nenhuma placa URTC montada. O bootloader da placa principal verifica um registo Ed25519 da imagem (`<image>.imgsig`) contra uma tabela de chaves públicas e não guarda nenhum segredo, e o bootloader do escravo de expansão verifica um SHA-256 simples e só instala uma imagem que a placa principal confirma; a tabela da compilação oficial contém as chaves públicas de assinatura de imagens das versões, e uma compilação de bancada confia numa chave pública de desenvolvimento, pelo que qualquer pessoa pode produzir uma imagem que um bootloader assim aceita; nada foi transmitido a uma placa real. Leia a [base de segurança](https://github.com/JuanenRac/URTC-DOCS/blob/main/docs/SECURITY_BASELINE.md) e o [modelo de ameaças](https://github.com/JuanenRac/URTC-DOCS/blob/main/docs/THREAT_MODEL.md) antes de confiar em qualquer afirmação deste repositório sobre a segurança de uma pessoa.

## 📋 Num relance

| | |
|---|---|
| Versão | `0.5.9` |
| Maturidade | Funcional |
| Testes | 1955 (`npm test`) |
| Tecnologia | Web Serial API / TypeScript |
| Destino | Um navegador web no PC do utilizador |
| Em hardware real | Só simulado: testado com emuladores, dublês de teste ou simuladores; não há registo de execução em hardware real para esta versão |

**Ir para:** [Visão geral](#-visão-geral) · [Arquitetura](#-arquitetura) · [Funcionalidades](#-funcionalidades) · [Segurança](#-segurança-e-proteção) · [Interfaces](#-interfaces) · [Início rápido](#-início-rápido) · [Testes](#-testes) · [Estrutura](#-estrutura-do-repositório) · [Relacionados](#-projetos-relacionados)

<!-- urtc-section:status_web_studio -->
## 🚦 Estado do projeto

🟢 feito e verificado · 🟡 funciona, com limites conhecidos · 🟠 a meio ou por verificar · 🔴 por fazer ou a não funcionar. Nada é verde se nunca correu em hardware real.

| Parte | Estado | O que o repositório consegue demonstrar |
| --- | :---: | --- |
| Software | 🟡 | Funciona num PC e contra o simulador; nunca foi usado com uma placa real. |
| Interface | 🟡 | A janela funciona e é verificada contra uma placa simulada; não foi experimentada com um adaptador real. |
| Testes | 🟢 | A bateria de testes passa na CI em cada envio. |
| Hardware real | 🟠 | Ainda não correu numa placa real: o ensaio de bancada continua pendente. |
| Idiomas e acessibilidade | 🟡 | A interface e a sua ajuda estão em oito idiomas; a utilização com teclado e leitor de ecrã não foi testada |
| Documentação | 🟡 | README em oito línguas e documentos de referência; as traduções não foram revistas por falantes nativos. |

<!-- /urtc-section:status_web_studio -->

## 🎯 Visão geral

Uma ferramenta complementar baseada no navegador para o **Universal Robot Tool Controller (URTC)** -
uma aplicação de página única em React/Vite que se destina a comunicar com hardware URTC real (nunca foi executada com nenhum) através de um
adaptador USB-CAN, por meio da [Web Serial API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Serial_API),
usando o mesmo formato de tramas SLCAN e o mesmo protocolo CAN que as duas ferramentas
de ambiente de trabalho que o acompanham, o [URTC Flasher](https://github.com/JuanenRac/URTC-FLASHER) e o
[URTC Tester](https://github.com/JuanenRac/URTC-TESTER). O objetivo é reunir os principais fluxos de trabalho dessas duas ferramentas num único separador do navegador, não uma demonstração simplificada das mesmas; a paridade completa ainda não foi alcançada (veja «Ainda não coberto» mais abaixo) - os separadores Flasher Studio e Tester Studio enviam e
recebem as tramas CAN reais descritas em `docs/CANBUS.TXT` do
[repositório de firmware do URTC](https://github.com/JuanenRac/URTC).

### O que é real e o que é uma sandbox

Esta aplicação tem dois tipos de separadores:

- **Separadores reais, controlados por hardware** - Flasher Studio, Tester Studio e o CAN
  Bus Protocol Analyzer. Estes só fazem alguma coisa depois de ligar um
  adaptador USB-CAN real (botão do cabeçalho, no canto superior direito); todos os comandos que
  enviam e todas as leituras que mostram vêm do barramento CAN (este caminho nunca foi executado com um adaptador ou uma placa reais). Isto inclui a
  **leitura real da câmara térmica** - o painel «Thermal Inspection» do Tester
  Studio (`0x250`/`0x251`/`0x254`/`0x255`) consulta através de CAN o array IR MLX90640 real
  da cabeça da ferramenta.
- **Separadores sandbox offline** - Control (catálogo de ferramentas), OLED,
  Specs/BOM e Thermal IR Inspection. Estes permitem explorar o catálogo de 25
  ferramentas, pré-visualizar os ecrãs de estado OLED, navegar pelo BOM/pinouts e
  ver uma imagem simulada de câmara térmica, tudo sem qualquer hardware ligado.
  O interruptor «FW v0.0 / v0.1» do cabeçalho só afeta estes separadores sandbox
  (que perfis de ferramenta seriam desbloqueados por uma dada compilação de firmware) - não tem
  qualquer relação com o que uma placa real ligada reporta.
  - **Não confunda as duas vistas térmicas**: o separador autónomo "Thermal IR
    Inspection" (`ThermalCameraViewer.tsx`) é ruído `Math.random()` 100% do lado
    do cliente, sem qualquer tráfego CAN - é uma maqueta de interface, não
    uma leitura de sensor. Os dados reais do MLX9064x só aparecem dentro do painel
    «Thermal Inspection» do Tester Studio, e apenas depois de o hardware estar
    ligado.

## 🧩 Papel no URTC

O URTC-WEB-STUDIO é a versão de navegador dos dois programas de ambiente de trabalho do URTC, URTC-FLASHER e URTC-TESTER: uma página React que fala com uma placa URTC através de um adaptador USB-CAN com Web Serial, com o mesmo enquadramento SLCAN e o mesmo protocolo CAN (as suas tabelas e vetores são gerados a partir do URTC-COMMON). Traz os seus principais fluxos para um separador do navegador sem instalar nada, e deixa o SWD/JTAG, que nenhum navegador consegue controlar, para o flasher de ambiente de trabalho. Tem também separadores sandbox que exploram as 25 ferramentas offline e não transmitem nada.

## 🏛️ Arquitetura

<p align="center">
  <img src="images/architecture.svg" alt="Arquitetura de URTC-WEB-STUDIO: quem o usa, o que contém e de que depende" width="100%">
</p>

Como as partes deste repositório se encaixam: quem o usa, o que contém e de que depende. A imagem é desenhada a partir de `docs/architecture.json` e verificada com o código.

### Stack tecnológica

- **Linguagem:** TypeScript
- **Framework de frontend:** React 19
- **Ferramenta de build:** Vite
- **Estilos:** Tailwind CSS
- **Ícones:** Lucide React
- **CRC32:** `crc-32` - verificação de integridade da imagem de firmware, espelha
  o próprio cálculo de CRC32 do bootloader
- **Transporte de hardware:** Web Serial API + formato de tramas SLCAN (sem dependências
  nativas, sem servidor backend de apoio)

<!-- urtc-section:screenshots -->
## 🖼️ Capturas de ecrã

Capturadas numa bancada de testes com dados de exemplo inventados e sem qualquer instalação real por trás.

<p align="center">
  <img src="images/screenshots/control.png" alt="Matriz de ferramentas e controlo" width="100%">
</p>

<p align="center"><em>Matriz de ferramentas e controlo: os 25 perfis de ferramenta do firmware com os seus jumpers e os controlos da ferramenta selecionada (sem placa ligada só simula; com uma placa ligada o seu botão coloca tramas reais no barramento, depois da confirmação de cada uma).</em></p>

<p align="center">
  <img src="images/screenshots/oled.png" alt="OLED e monitor de hardware" width="100%">
</p>

<p align="center"><em>OLED e monitor de hardware: o ecrã de estado da ferramenta, os cinco jumpers de identificação, o LED de estado e o anel de 8 LED (separador de simulador).</em></p>

<p align="center">
  <img src="images/screenshots/flasher.png" alt="Flasher" width="100%">
</p>

<p align="center"><em>Flasher: o mapa de flash da placa, a imagem e o seu manifesto prontos a enviar e as opções de uma atualização CAN-OTA (placa modelada; não se envia nada).</em></p>

<p align="center">
  <img src="images/screenshots/thermal.png" alt="Inspeção térmica" width="100%">
</p>

<p align="center"><em>Inspeção térmica: uma imagem em falsa cor de uma matriz de infravermelhos de 32×24 com um ponto quente simulado (separador de simulador).</em></p>

<p align="center">
  <img src="images/screenshots/tester.png" alt="Diagnóstico do Tester" width="100%">
</p>

<p align="center"><em>Diagnóstico do testador: a caixa negra e os contadores térmicos ao longo do tempo, lidos de uma placa modelada.</em></p>
<!-- /urtc-section:screenshots -->

## ✨ Funcionalidades

### Flasher Studio - cobertura real de funcionalidades

Portado a partir do próprio `flasher_protocol.py` do `URTC-FLASHER`, contra os mesmos
CAN IDs:

- **Atualização CAN-OTA da placa principal** (`0x7F0`-`0x7F7`): acionador de
  entrada no bootloader, registo Ed25519 da imagem (testado apenas contra um simulador), transferência paginada com controlo de
  fluxo por ACK de página e repetições com espera crescente, CRC32 + END_UPDATE com versão declarada,
  e tratamento do estado terminal (incluindo a recuperação de uma trama de
  confirmação perdida da mesma forma que a ferramenta de ambiente de trabalho - volta a
  consultar a versão em vez de reportar uma falsa falha).
- **Atualização CAN-OTA do escravo de expansão** (`0x210`-`0x21A`, retransmitida através da
  própria ponte I2C da placa principal) - mesmo esquema de assinatura/CRC, sem ACK de página
  nem sinal de vida neste caminho (corresponde ao protocolo real; o progresso é consultado
  periodicamente, não enviado espontaneamente).
- **Autorização de downgrade** (`0x7FD`) - uma caixa de seleção protegida por confirmação
  que autoriza a tentativa atual a contornar a verificação anti-rollback do bootloader,
  para uma reversão deliberada para uma versão mais antiga.
  Um bootloader atual só a permite com uma ordem assinada (testado apenas com um simulador): o ficheiro
  `<imagem>.bin.downgrade`, selecionado com o `.bin` (ou publicado junto dele).
  Sem ele, a atualização não começa. Um bootloader anterior não precisa de
  ficheiro nenhum.
- **Apagamento da F-RAM antes de gravar** (`0x192`), opcional, apenas na placa principal.
- **Consulta do contador de erros CAN** (`0x7FB`/`0x7FC`, TEC/REC lidos diretamente
  dos próprios registos de erro do controlador CAN) - distingue um problema genuíno
  do barramento de um problema do lado da aplicação/bootloader.
- **Leitura de volta / cópia de segurança do firmware por CAN** (`0x7FE`/`0x7FF`) - lê o conteúdo
  atual da ranhura principal antes de o sobrescrever, a um ritmo de 2KB/página
  com ACKs do host, e guarda-o como uma transferência `.bin`.
- **Consulta da versão da placa em direto** (`0x7F8`/`0x7F9`/`0x7FA`/`0x7E9`) - mostra o
  emissor real da resposta (app ou bootloader), o HardwareID e a versão, não um interruptor
  simulado.
- **Assinatura e resumos publicados** - cada imagem da compilação do URTC traz
  `<file>.manifest.json` (versão, `sha256` e, só numa imagem compilada com uma chave para os bootloaders anteriores, o valor `hmac_sha256` que o bootloader espera, um HMAC-SHA256 de chave partilhada que só os bootloaders da geração anterior verificam; o registo Ed25519 que os atuais verificam é o ficheiro `<file>.imgsig` junto à imagem, que a aplicação envia ao bootloader) e `<file>.sha256`. A aplicação envia essa assinatura publicada,
  um `sha256` do manifesto que não corresponda ao ficheiro **bloqueia** a gravação,
  e a versão do manifesto é a que é comunicada ao bootloader. Um ficheiro escolhido
  a partir do disco precisa do seu registo de assinatura (`<file>.imgsig`),
  escolhido em conjunto: os bootloaders atuais não instalam nada sem ele. Experimentado apenas com um bootloader simulado. Uma chave
  de assinatura introduzida para essa gravação só serve para uma placa de bancada
  com um bootloader da geração anterior, quando não há nem registo nem assinatura
  publicada.
- **Número de patch do firmware** (`0x7E9`, e o `0x218` alargado do escravo) -
  o firmware instalado e a imagem selecionada são mostrados como
  maior.menor.patch. O patch só entra na comparação quando os dois lados o
  trazem; uma placa anterior (não envia `0x7E9`) continua a funcionar com
  maior.menor; e o patch só vai em END_UPDATE para um bootloader que o tenha
  anunciado. O registo diz se a imagem é mais antiga, igual ou mais recente do
  que o comunicado pela placa.
- **Cabeçalho dentro da imagem** - uma imagem construída com o cabeçalho selado indica, no ficheiro, a placa a que se destina, a sua versão, o seu comprimento e o seu CRC-32. Antes da primeira trama, a página recusa uma imagem para outra placa, uma versão diferente da do nome do ficheiro, um comprimento ou um CRC-32 que não coincidem, um cabeçalho que ninguém selou e um ficheiro `.urimg` carimbado. Uma imagem anterior sem cabeçalho é gravada com um aviso; o seletor **Cabeçalho da imagem** (aceitar, aceitar com um aviso, exigir cabeçalho) altera isso e fica memorizado neste navegador. Um cabeçalho presente é sempre verificado.
- **Firmware da release mais recente do GitHub** - os binários são anexos da
  release de cada versão do URTC, não ficheiros no git. A lista vem da API de
  releases de `JuanenRac/URTC` (apenas as imagens de aplicação da placa
  selecionada, cada uma com o seu `.sha256` e o seu `.manifest.json`); uma
  imagem transferida tem de corresponder aos resumos que a release publica, e
  mantêm-se as verificações de imagem, manifesto e assinatura. O GitHub serve os
  ficheiros a partir de um anfitrião que não envia cabeçalhos CORS, pelo que um
  navegador pode não os conseguir transferir: o registo di-lo, e a imagem pode
  ser tirada da pasta incluída, ou transferida da página da release e escolhida
  com Procurar em conjunto com o seu `.manifest.json`.
- **Configuração da placa**: tipo de placa de expansão / variante do sensor MLX9064x /
  configuração livre de ferramenta (pinos de ID `11111`) / informação de periféricos e
  número de série - `0x1A0`-`0x1A7`.

#### SWD/JTAG - não disponível a partir de um navegador, por conceção

Não existe nenhuma Web API capaz de controlar uma sonda de depuração SWD/JTAG - o Web Serial
só comunica com dispositivos de comunicação série (como um adaptador USB-CAN), não com o
protocolo próprio de uma sonda, e o STM32CubeProgrammer/pyOCD são subprocessos nativos
que a ferramenta de ambiente de trabalho invoca. Esta é uma limitação estrutural de
correr numa sandbox de navegador, não uma funcionalidade em falta aqui. O separador
SWD/JTAG do Flasher Studio explica os comandos exatos que a ferramenta de ambiente de
trabalho `URTC Flasher` executaria localmente, para referência - use essa ferramenta
diretamente para programação de chip completo, verificações de option-byte/RDP, ou uma
cópia de segurança completa da flash antes de um apagamento total.

### Tester Studio - cobertura real de funcionalidades

Portado a partir dos painéis do painel Qt Quick do `URTC-TESTER`
(`assets/qml/TesterDeck.qml`), contra os mesmos CAN IDs:

- Um painel por ferramenta (ferro de soldar + alimentador de fio, ferramentas de
  movimento de motor de passo simples partilhadas, recolha por vácuo, broca, AOI,
  laser, aquecedor/movimento/ventoinhas de impressora 3D, sonda de digitalização,
  eletroíman, soldadora por pontos/ultrassons, sonda voadora incl. o caminho
  avançado ADS1115, cura UV, retrabalho com ar quente, crimpagem, inspeção
  térmica, dosagem de pasta), cada um enviando os bytes de comando reais da
  ferramenta e descodificando a sua telemetria real.
- **Caixa de seleção ativa + keepalive** para todas as ferramentas com um cão de guarda de
  comunicação do lado do firmware (ferro de soldar, laser, cura UV, retrabalho com
  ar quente, bico de impressora 3D - reenvio a cada 150ms sob um cão de guarda de
  250ms; ventoinha de camada da impressora 3D - reenvio a cada 400ms sob o seu próprio
  cão de guarda de 1000ms), com os mesmos intervalos de reenvio da ferramenta de
  ambiente de trabalho. Ao desmarcá-la, mudar de painel ou de separador, desligar ou
  fechar a página é enviado o comando de desligar da ferramenta.
- **Controlos Globais** (`0x100`), passagem direta SPI da **Placa de Expansão** + consulta
  TMC DIAG0 (`0x180`-`0x183`), consulta/apagamento da **F-RAM** (`0x190`-`0x192`),
  **Autoteste** (verificações seguras, em repouso, por ferramenta), um
  **Monitor de Barramento em Bruto** com exportação de traço `.trc`/`.asc`, e um injetor de
  **Trama Personalizada** com um intervalo de repetição opcional - validado como o
  próprio injetor de tramas do CAN Bus Protocol Analyzer: um identificador fora de
  `0`-`7FF`, um byte de dados inválido ou mais de 8 bytes é recusado com uma
  mensagem, nunca mascarado, descartado nem cortado. Os identificadores que só a
  placa transmite são recusados, e as escritas na memória da placa, os comandos do
  bootloader e os dos atuadores são confirmados antes.
- **Detetar Hardware** consulta a ferramenta ativa real (`0x110`/`0x111`) e a
  versão da placa (`0x7F8`/`0x7F9`), e um erro crítico declarado (`0x111` byte 1)
  surge como um banner de falha em direto.

- **Separador Evidências.** Lê os registos (`urtc-evidence/1`) que o flasher, o tester e o updater escrevem, dos ficheiros que a pessoa escolhe (não se carrega nada), verifica cada um com as mesmas regras e o mesmo resumo que o código comum e lista-os do mais recente para o mais antigo, com filtros por tipo, resultado e texto, um resumo, o problema de cada registo inválido e uma exportação em CSV. Um registo assinado com Ed25519 mostra se a assinatura coincide, e uma lista de chaves de confiança (alias e chave pública, só chaves públicas, guardada neste navegador e nunca enviada) faz com que diga «assinada por <alias>» ou «assinatura válida, chave desconhecida». A lista pode ser guardada num ficheiro JSON e podem adicionar-se chaves a partir de um ficheiro (um ficheiro com uma única entrada errada é recusado por inteiro); a página está nos oito idiomas.

- **Tramas construídas por funções puras.** As tramas dos painéis (LED e anel de estado, passagem direta SPI, funções opcionais, bico e extrusor da cabeça de impressora 3D, pulso de soldadura, movimentos do motor de passo) são construídas em `toolFrames.ts` e as da atualização do firmware (START_UPDATE, os quatro blocos de assinatura, as tramas de dados da imagem e END_UPDATE) em `flashFrames.ts`; um valor que não cabe no seu campo é levado ao mais próximo que caiba, e os testes fixam os bytes.

- **Bancada do rack com respostas.** O rack simulado responde a cada ordem com a sua trama de resposta (uma confirmação, ou uma recusa com o motivo); o `rackSim.ts` escreve-a e lê-a (`encodeRackReply`, `parseRackReply`), o painel da bancada diz o motivo na língua da página e um comando retido por chegar cedo demais é uma recusa com o seu motivo, como no firmware.

- **Separador Traços CAN.** Abre um traço gravado (`.trc`, `.asc`, um registo do candump, linhas JSON ou o JSON que exporta) e lista as suas tramas nomeadas com a especificação (`canTrace.ts`, com os mesmos esquemas que os painéis): as recusas e as falhas são marcadas, tal como as tramas demasiado curtas, duplicadas, fora de ordem ou seguidas de um silêncio longo; a tabela filtra por identificador, tipo, nó, resultado, tempo e texto, uma linha de tempo mostra onde estão as recusas e a seleção é guardada em CSV ou JSON. O ficheiro é lido na página (nada é enviado e nada do que contém é executado), até 5 MB e 200.000 tramas (a tabela desenha só as linhas visíveis e percorre-se com o teclado; uma linha ilegível é contada e listada, nunca escondida); a página existe em oito idiomas.

<!-- urtc-section:heads -->
### Várias cabeças de ferramenta num barramento

O firmware pode fazer várias cabeças de ferramenta partilharem um barramento CAN (a extensão multinó). Vem **desativada por defeito**, e um barramento com uma só cabeça funciona exatamente como antes. A janela **Cabeças** encontra as cabeças, lista cada uma com o seu endereço, ferramenta e número de série, e mostra o seu estado: pronta, selecionada, conflito de endereço, falha retida, no seu bootloader ou perdida. Seleciona uma, o programa pede confirmação e só depois lhe envia alguma coisa; enquanto houver várias cabeças no barramento, um comando é recusado até uma estar selecionada e o ter confirmado. Se a cabeça selecionada se perder, todas as cabeças passam ao estado seguro (uma caixa da janela desativa-o). Só foi testada contra um modelo do barramento, não com placas. Veja `docs/MULTINODE.md` em URTC-COMMON.
<!-- /urtc-section:heads -->

## 🔒 Segurança e proteção

| Ameaça | Defesa |
|---|---|
| Uma trama mal formada chega ao fio ou ao ecrã | Os dois sentidos da ligação SLCAN são validados: um identificador fora de `0x000`-`0x7FF`, uma carga acima de 8 bytes ou um byte fora de `0x00`-`0xFF` é recusado antes de ser escrito, e uma linha recebida que não é uma trama SLCAN verdadeira é descartada |
| Um segredo segue na página | A aplicação não contém nenhuma chave de assinatura: o Flasher Studio só envia a assinatura que a compilação do URTC publicou junto de cada imagem, pelo que a página pode ser alojada publicamente |
| Uma imagem de firmware errada ou adulterada | Um manifesto cujo `sha256` não coincide com o ficheiro bloqueia a gravação; cada imagem de uma release oficial traz uma assinatura de release Ed25519 que a página verifica no navegador antes de enviar a imagem |
| Uma resposta simulada tomada por real | Os separadores sandbox OLED e Thermal IR não transmitem nada e, com uma placa ligada, não respondem nada; o separador Control só simula sem placa ligada; as suas tramas são marcadas SIM e um traço reproduzido REPLAY |
| Uma ação sobre a placa por engano | Laser, berbequim, cura UV, soldadura, aquecedores, movimento, dosagem de pasta, escritas na memória da placa, tramas arriscadas escritas à mão e uma imagem assinada com a chave pública de desenvolvimento pedem primeiro uma confirmação |
| Um atuador que fica a funcionar | Cada ferramenta com cão de guarda no firmware é mantida viva por um reenvio e desligada quando o painel é substituído, o separador muda, a placa é desligada ou a página fecha; STOP ALL desliga tudo o que a página mantém vivo |
| Uma página que carrega código de outro lado | Uma política de segurança de conteúdo: scripts só da própria página, ligações só a si mesma e ao GitHub |

STOP ALL é um comando de software, não uma paragem de emergência, e nenhuma das verificações acima é uma função de segurança.

### Separação do simulador e confirmações (verificações de software, não funções de segurança)

- Os separadores de sandbox (OLED, Thermal IR) não transmitem nada. As suas tramas levam a marca SIM e, enquanto há uma placa ligada, não produzem nenhuma resposta simulada. Das mensagens predefinidas do analisador de protocolo só são enviadas a uma placa ligada as consultas simples; as restantes continuam simuladas.
- O separador Control pode enviar tramas reais, e fá-lo sempre que haja uma placa ligada e o interruptor «Permitir o envio para a placa real» esteja ativo (está por predefinição; desativado, o separador só simula, nada chega ao barramento e a PARAGEM continua a funcionar): o botão coloca a trama no barramento depois de confirmada. O valor de referência do ferro de soldar pode ser enviado uma vez ou mantido: um valor mantido é renovado a cada 100 ms durante um tempo limitado (30 s por omissão, de 5 a 120 no campo junto ao botão) e termina com PARAGEM, quando o tempo acaba, quando a janela perde o foco, quando sair do separador ou quando a ligação se perde, sempre com a trama de desligar. O berbequim e o laser são uma única trama confirmada cada um, com duas confirmações (a segunda com um texto explícito) e sem renovação. Um valor fora dos limites da ferramenta é recusado, cada trama pede a sua própria confirmação (um berbequim ou um laser que já está ligado só volta a perguntar quando a potência muda mais do que a percentagem do ficheiro de configuração, 10 % por omissão) e PARAGEM está sempre visível. Sem placa ligada, o separador só simula contra o gémeo e nada chega ao barramento.
- Três definições de `src/lib/controlConfig.json` dão os valores por predefinição dos interruptores, e depois vale a escolha que a pessoa faz no navegador: `real_send_enabled` (ativo; o interruptor acima), `require_release_signature` (desativado; a caixa «Exigir uma assinatura de lançamento verificada» da página do flasher: uma imagem do pacote ou de um lançamento do GitHub cuja assinatura falta ou não está verificada é recusada antes de enviar o que quer que seja) e `allow_unsigned_image` (desativado; a caixa «Permitir uma imagem sem assinatura de lançamento, após confirmação»: uma imagem sem assinatura verificada é recusada e, com ela ativa, uma janela nomeia o ficheiro e o seu sha256 e pede um sim explícito; o aviso, a resposta e o sha256 vão para o registo do flasher). `require_release_signature` recusa sem perguntar.
- O Tester Studio mostra um painel de ferramenta apenas para a ferramenta que a própria placa comunicou (`0x111`), e nenhum antes de a placa responder.
- Laser, berbequim, cura UV, soldadura, aquecedores, movimento, dosagem de pasta, escritas na memória da placa e tramas escritas à mão que envolvam risco pedem confirmação antes.
- **PARAR TUDO** no cabeçalho (visível com a ligação ativa) desliga todos os atuadores que esta página mantém ativos; fechar a página e desligar fazem o mesmo. É um comando de software, não uma paragem de emergência.
- Gravar uma imagem assinada com a chave de desenvolvimento pública pede antes uma confirmação, porque essa chave não prova quem fez a imagem.
- Quando a placa declara um erro crítico, o aviso indica também o motivo da proteção contra fuga térmica, se a placa o comunicar.
- **Reprodução de um traço gravado** (CAN Bus Protocol Analyzer): um ficheiro `.trc` ou `.asc`, por exemplo o que o Raw Bus Monitor exporta, reproduz as suas tramas recebidas no registo e nos painéis sem placa, de 0,25x a 10x e, se quiser, em ciclo. As tramas são marcadas REPLAY, não se transmite nada, uma gravação nunca responde a um pedido, nunca é exportada como algo que a placa disse e a reprodução fica em pausa enquanto houver uma placa ligada.

### Nota de segurança: nenhuma chave de assinatura nesta aplicação

Desde a versão 0.2.3 esta aplicação **não** contém nenhuma chave de assinatura HMAC-SHA256.
A compilação do URTC assina ela própria cada imagem de aplicação (uma release oficial não é assinada com a chave pública de desenvolvimento, uma compilação de bancada é; `signing_key_kind` no manifesto diz qual) e publica a assinatura a seu lado; o Flasher
Studio apenas transporta essa assinatura - o mesmo modelo do `URTC Flasher` de
ambiente de trabalho. Nada secreto é incluído no pacote JS, pelo que a página pode
ser alojada publicamente.

A única exceção é uma imagem compilada por si, sem registo nem assinatura
publicada, para uma placa de bancada com um bootloader da geração anterior: a
aplicação pede então a sua chave de assinatura HMAC, mantém-na em memória apenas
para essa gravação e nunca a armazena. As imagens assinadas com a
chave de desenvolvimento PÚBLICA (`signing_key_kind: "dev"` no manifesto)
só se instalam em placas cujo bootloader tenha sido compilado da mesma forma - o
registo indica-o. Consulte o `docs/FIRMWARE_SIGNING.TXT` do URTC.

A pasta **não está no git**: cria-a `npm run sync-firmware` (a CI e a compilação do Pages executam-no antes dos testes e da compilação). **Segurança da página**: os scripts, os estilos, os tipos de letra e as imagens vêm da própria página (os tipos de letra vão empacotados com a aplicação, nenhum pedido vai para um servidor de tipos de letra), só são permitidos em linha os atributos de estilo que o React escreve, e a página só alcança a sua própria origem e os servidores do GitHub que servem as releases (Content-Security-Policy no `index.html` compilado). Um servidor que possa enviar cabeçalhos usa `public/_headers` (a mesma política, `Permissions-Policy: serial=(self)` e nada mais poderoso); o GitHub Pages não pode enviar cabeçalhos, por isso aí só vale a política que a própria página leva.

`public/firmware/` contém exatamente os ficheiros que o URTC publicou (mesmos
nomes, mesmos bytes, com os seus ficheiros auxiliares). Os binários do URTC não
estão no git: são anexos da release de cada versão no GitHub.
`npm run sync-firmware` transfere a release mais recente
(`npm run sync-firmware -- --tag v0.3.5` para uma em concreto), ou recebe uma
pasta local como argumento (`npm run sync-firmware -- ../URTC/firmware` para
uma compilação de bancada). Em ambos os casos verifica cada resumo e os campos de
assinatura antes de tocar em `public/firmware/`, e regenera
`src/lib/bundledFirmware.ts`; um teste verifica o pacote contra os seus
manifestos.

Cada ficheiro de uma release oficial tem uma assinatura de release (`<ficheiro>.sig`, Ed25519): a sincronização verifica-a quando existe e recusa uma errada; um conjunto sem assinaturas (uma pré-release de bancada ou uma compilação local) precisa de `--allow-unsigned`. A página verifica a mesma assinatura no navegador (Web Crypto) antes de enviar uma imagem incluída ou uma imagem de uma release do GitHub para uma placa, e pára se não for válida.

## 🔌 Interfaces

- Um adaptador USB-CAN com firmware **SLCAN** (p. ex. um CANable com
  `candlelight`/`slcan`, ou qualquer adaptador que fale o protocolo série SLCAN
  `lawicel` padrão) - a mesma classe de adaptador que ambas as ferramentas de
  ambiente de trabalho suportam através do seu próprio transporte Serial.
- O barramento configurado a **1 Mbit/s** (500 kbit/s para placas antigas). Ao ligar, a aplicação experimenta por ordem 1000, 500, 250, 125 kbit/s e as restantes velocidades padrão e fica com a primeira em que uma placa responde a um pedido de versão; ainda não é possível escolher a velocidade à mão nem apenas escutar sem que uma placa responda.
- **Um barramento que mistura velocidades** reconhece-se pelos seus sintomas, não por uma velocidade que as cabeças declarem (uma cabeça a outra velocidade não se ouve): a página julga as tramas de saúde (`0x1B8`) que chegam de facto e mostra um aviso quando as cabeças que se ouvem comunicam contadores de erros ou um bus-off, ou quando há no barramento uma cabeça indicada como feita para 500 kbit/s. Os limiares ficam guardados neste navegador com a chave `urtc-web-studio-bus-health` como um objeto JSON igual à secção `bus_health` das outras ferramentas (`tec_warn`, `rec_warn`, `bus_off_warn`, inteiros de 1 a 255, e `legacy_heads`); o que não se conseguir ler dá os valores por omissão (96, 96, 1). O juízo é a cópia em TypeScript do módulo Python do URTC-COMMON e é mantido com os mesmos casos. Testado com tramas; nada correu num barramento real.
- Um navegador com suporte de Web Serial - **Chrome ou Edge**. O Firefox e o Safari
  não implementam Web Serial e não conseguirão ligar de todo.
- O Web Serial exige um contexto seguro (HTTPS) ou `localhost` - e não pode ser usado
  a partir do interior de um iframe. Se estiver a pré-visualizar esta aplicação dentro de uma
  moldura incorporada, abra-a primeiro no seu próprio separador.

### Validação de tramas CAN

Ambos os sentidos da ligação SLCAN são validados antes de qualquer coisa chegar à
interface ou ao cabo (`src/hooks/useSerialCanBus.ts`):

- **Saída** - `sendFrame()` recusa-se a serializar um comando cujo
  identificador fique fora do intervalo CAN padrão de 11 bits (`0x000`-`0x7FF`),
  cuja carga exceda 8 bytes, ou cuja carga contenha um byte fora de
  `0x00`-`0xFF`. A interface mostra «Refusing malformed CAN frame: ...» em vez de
  escrever texto inválido na porta série.
- **Entrada** - `processBuffer()` exige uma correspondência real
  `t<3-hex ID><1-hex DLC 0-8><hex payload>` antes de converter uma linha
  SLCAN recebida num `CanFrame`; um DLC fora de `0`-`8` ou uma carga mais curta
  do que o seu próprio comprimento declarado é registado na consola e descartado em vez de
  ser entregue a um painel de ferramenta como um byte `NaN`. Uma marca de tempo
  opcional do adaptador no final continua a ser aceite depois de uma carga válida.

## 🚀 Início rápido

### Pré-requisitos

- Node.js 20 LTS+
- npm

### Instalação

```bash
git clone https://github.com/JuanenRac/URTC-WEB-STUDIO.git
cd URTC-WEB-STUDIO
npm install
```

### Modo de desenvolvimento

Executa a aplicação com o servidor de desenvolvimento do Vite e recarregamento em direto:
- **Windows:** faça duplo clique em `dev.bat` ou execute `npm run dev`
- **Linux/Mac:** execute `./dev.sh` ou `npm run dev`

Depois abra `http://localhost:3000` no Chrome ou no Edge.

O servidor de desenvolvimento escuta apenas em `localhost`: o Web Serial funciona com https ou em localhost, por isso abri-lo à rede não traria nada.

### Compilação estática

Compila para um pacote estático e otimizado em `dist/site/`:
- **Windows:** faça duplo clique em `build.bat` ou execute `npm run build`
- **Linux/Mac:** execute `./build.sh` ou `npm run build`

Este é um site estático simples - não existe nenhum componente de servidor incluído (ao
contrário do próprio `server.ts` do `HYDRA-UMC STUDIO`). Pré-visualize localmente a pasta
`dist/site/` compilada com:

```bash
npm run preview
```

ou sirva o `dist/site/` com qualquer alojamento de ficheiros estáticos à sua escolha. O `npm run lint`
executa o compilador de TypeScript em modo de apenas verificação.

A página compilada declara uma política de segurança de conteúdo (scripts só da própria página; ligações só a si mesma e ao GitHub) e carrega cada separador quando é aberto pela primeira vez. `npm run test:e2e` conduz-a num Chromium real perante uma placa modelada; ainda não foi experimentada com um adaptador real.

<!-- urtc-section:compatibility -->
### Requisitos e compatibilidade

As versões dos programas URTC que funcionam em conjunto, e a versão do protocolo que cada uma fala, constam da tabela de compatibilidade que o URTC-COMMON gera: [docs/COMPATIBILITY.md](https://github.com/JuanenRac/URTC/blob/main/docs/COMPATIBILITY.md). As notas de uma versão dos repositórios que incluem `tools/changelog_section.py` (o firmware, o flasher, o tester e o updater) são a secção do CHANGELOG dessa versão seguida desta tabela: `python tools/changelog_section.py VERSION --compat`.
<!-- /urtc-section:compatibility -->

## 🧪 Testes

`npm test` (Vitest) executa 1955 testes da lógica pura: análise de SLCAN, emparelhamento de pedidos e respostas, verificações de imagens de firmware e manifestos, assinaturas de release, limites de ferramenta, confirmações, as regras que separam o simulador do barramento real, exportação e reprodução de traços, o seletor de nós, o simulador do rack, o registo de sessão guardado, a cópia offline, a sincronização do firmware e os oito idiomas da interface. `npm run lint` verifica os tipos do código e `npm run test:e2e` executa 25 verificações de ponta a ponta num Chromium real contra um adaptador e uma placa modelados (`npm run test:coverage` acrescenta um mínimo de cobertura). Os ecrãs e o transporte Web Serial não têm testes unitários próprios; as verificações de ponta a ponta comandam-nos. Nada disto correu contra um adaptador ou uma placa reais.

## 🏗️ Compilação e publicação

### GitHub Pages (opcional: ativo enquanto a variável do repositório for true)

O repositório pode publicar o site compilado no GitHub Pages (fluxo `.github/workflows/pages.yml`: `npm ci`, verificação de tipos, testes, `npm run build` com o caminho base do projeto e depois `upload-pages-artifact` e `deploy-pages`). **O fluxo é opcional**: os seus dois trabalhos só correm quando a variável do repositório `URTC_PAGES_ENABLED` vale `true` (Settings > Secrets and variables > Actions > Variables), o que acontece desde a primeira release oficial assinada do URTC. A compilação executa então `npm run sync-firmware -- --require-official`: usa apenas o firmware da última release oficial (nunca uma pré-release), recusa qualquer ficheiro sem assinatura de release válida e qualquer imagem de aplicação compilada com a chave pública de desenvolvimento, pelo que a página publicada não pode conter imagens da chave de desenvolvimento. O Pages também tem de ser ativado uma vez (Settings > Pages > Source: GitHub Actions); com a variável por definir o fluxo é ignorado. O Web Serial precisa de um navegador baseado em Chromium e de https, que o Pages fornece.

A `version` de `package.json` e a de `urtc.project.json` só mudam com um passo explícito (`python bump.py`, que mantém as duas iguais e escreve a entrada do registo de alterações); `build.bat` / `build.sh`, `npm run build`, `npm run dev`, `npm run lint` e `npm run preview` nunca alteram a versão.

## 📂 Estrutura do repositório

<p align="center">
  <img src="images/repository-structure.svg" alt="Estrutura do repositório URTC-WEB-STUDIO" width="100%">
</p>

<details>
<summary>Versão em texto da árvore</summary>

```text
URTC-WEB-STUDIO/
├── src/                                           a aplicação: componentes, hooks, a lógica de CAN, SLCAN e firmware, os oito ficheiros de idioma e as tabelas geradas
├── docs/                                          arquitetura, compilação e execução, contrato de integração
├── e2e/                                           verificações de ponta a ponta e o modelo da placa
├── public/                                        firmware incluído, cabeçalhos, manifesto web
├── scripts/                                       sincronização do firmware e service worker
├── tools/                                         verificação de compilação e ferramentas partilhadas
├── images/                                        faixa e imagens deste README
├── .github/                                       fluxo de CI e modelos de issues e pull requests
├── build.sh build.bat                             scripts de compilação
├── build-test.sh build-test.bat                   scripts de compilação e testes que não alteram nada no repositório
├── test.sh test.bat                               executam os testes
├── urtc.project.json                              manifesto: versão, papel, maturidade e comando de compilação
├── CHANGELOG.md                                   o que mudou em cada versão
├── SECURITY.md SUPPORT.md LICENSE                 política de segurança, suporte e licença
├── CONTRIBUTING.md CODE_OF_CONDUCT.md             como contribuir e código de conduta
├── .gitattributes .gitignore                      definições do Git
├── dev.sh dev.bat                                 instalar e arrancar o servidor de desenvolvimento
├── bump.py bump_manifest_version.py               scripts que sobem a versão
├── index.html                                     página de entrada do Vite
├── ruff.toml                                      definições do ruff, o verificador dos scripts Python
├── package.json package-lock.json tsconfig.json   pacotes, versões fixadas, TypeScript
├── playwright.config.ts vite.config.ts            definições do Vite e das verificações de ponta a ponta
├── playwright.screenshots.config.ts               definições do Playwright para as capturas do README
├── urtc_i18n.lock.json                            bloqueio dos ficheiros de idioma gerados
└── NOTICE LICENSE.md                              aviso de direitos de autor e licença da documentação
```

</details>

A lista anotada de cada ficheiro de código, uma linha por ficheiro, está em [docs/SOURCE_MAP.md](docs/SOURCE_MAP.md).

## 🗺️ Roteiro e limites conhecidos

- Um modo só de escuta e a escolha da velocidade à mão: não é possível entrar num barramento em que nenhuma placa responde.
- A leitura da imagem térmica não verifica antes se o sensor está pronto nem repete um bloco perdido.
- Transferir um ficheiro de firmware diretamente da release do GitHub dentro do navegador: o GitHub serve os ficheiros de uma release a partir de um anfitrião sem cabeçalhos CORS, pelo que a transferência pode ser bloqueada (a imagem incluída, ou um ficheiro escolhido do disco com o seu `.manifest.json`, funcionam sempre).

## 🌍 Idiomas

O README e os textos existem em inglês, espanhol, francês, italiano, alemão, chinês, japonês e português europeu. Os nomes do chinês e do japonês na lista de idiomas estão escritos na sua própria língua, como os dos outros idiomas da lista.

## 🔗 Projetos relacionados

O URTC é feito de repositórios independentes, cada um com a sua versão, os seus testes e o seu README. Esta é a família, por grupos:

* **URTC Tool Platform:**
  * [URTC](https://github.com/JuanenRac/URTC) - firmware da placa da cabeça de ferramenta (25 perfis de ferramenta, bootloader CAN) e a referência do protocolo CAN.
  * [URTC-COMMON](https://github.com/JuanenRac/URTC-COMMON) - o protocolo CAN escrito uma só vez como dados (especificação, tabelas geradas, vetores de conformidade) e o código que os programas partilham.
  * [URTC-FLASHER](https://github.com/JuanenRac/URTC-FLASHER) - ferramenta de ambiente de trabalho que atualiza o firmware da placa por CAN ou por SWD/JTAG.
  * [URTC-GATEWAY](https://github.com/JuanenRac/URTC-GATEWAY) - gateway à frente do barramento CAN: só deixa passar os identificadores de uma lista, limita a sua frequência e pede uma chave de sessão.
  * [URTC-SMART-RACK](https://github.com/JuanenRac/URTC-SMART-RACK) - lógica em C independente do hardware e protocolo de comandos para um suporte de ferramentas com pré-aquecimento e acompanhamento do ciclo de vida.
  * [URTC-TESTER](https://github.com/JuanenRac/URTC-TESTER) - tester de ambiente de trabalho do barramento CAN em direto que mostra os controlos e a telemetria do perfil de ferramenta que uma placa reporta.
  * [URTC-VISION-TOOL](https://github.com/JuanenRac/URTC-VISION-TOOL) - protocolo de tramas de sensor em C e um acompanhante em Python térmico/RGB para uma cabeça de ferramenta de inspeção.
  * **URTC-WEB-STUDIO** (este repositório) - aplicação de navegador que grava e testa a placa por Web Serial e SLCAN, sem instalar nada.
* **Ecosystem Operations:**
  * [URTC-DEVTOOLS](https://github.com/JuanenRac/URTC-DEVTOOLS) - as ferramentas de repositório partilhadas da família como um conjunto com versão e um ficheiro de bloqueio que distingue uma cópia editada de uma desatualizada.
  * [URTC-DOCS](https://github.com/JuanenRac/URTC-DOCS) - arquitetura, interfaces, base de segurança e catálogo gerado do ecossistema, mais as ferramentas que comparam todos os repositórios.
  * [URTC-UPDATER](https://github.com/JuanenRac/URTC-UPDATER) - ferramenta de ambiente de trabalho que deteta, instala e atualiza os repositórios da família URTC, uma ação explícita de cada vez.

**Projetos irmãos (independentes, com a mesma base e as mesmas ferramentas):**

* **[HYDRA-UMC-DOCS](https://github.com/JuanenRac/HYDRA-UMC-DOCS)** - projeto irmão: o centro de documentação do HYDRA-UMC, um ecossistema independente que partilha a base e as ferramentas com este
* **[ARMOR-DOCS](https://github.com/JuanenRac/ARMOR-DOCS)** - projeto irmão: o centro de documentação do A.R.M.O.R., o ecossistema de segurança, também independente e sobre a mesma base
* **[JuanenRac](https://github.com/JuanenRac/JuanenRac)** - o perfil e o painel de estado de todos os ecossistemas

## 📚 Documentação

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — como a interface, as definições
  persistidas e a autoridade do transporte externo se mantêm separadas, e porque
  é que os separadores sandbox têm de expor estados offline/indisponível em vez de
  apresentar dados simulados como reais.
- [`docs/BUILD_AND_RUN.md`](docs/BUILD_AND_RUN.md) — o caminho de validação
  não mutante `build-test.bat`/`.sh` (TypeScript + testes, sem alterações de versão
  nem de CHANGELOG), `dev.bat`/`.sh` para desenvolvimento local, e porque é que o
  material de assinatura OTA nunca pertence à configuração do navegador.
- [`docs/TRACE_VIEWER.md`](docs/TRACE_VIEWER.md) — o que o separador Traços CAN lê, como nomeia e marca cada trama, os seus limites e o CSV e o JSON que escreve.
- [`docs/INTEGRATION_CONTRACT.md`](docs/INTEGRATION_CONTRACT.md) — o que este
  cliente deve fazer perante um esquema desconhecido, uma identidade de destino
  em falta ou um resultado de API malformado, e porque é que a autoridade real de
  gravação permanece no servidor ou nas ferramentas de ambiente de trabalho dedicadas.

- **[CONTRIBUTING.md](CONTRIBUTING.md)** — tecnologias utilizadas e diretrizes de código para um pull request.
- **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** — as normas de comportamento esperadas nesta comunidade.
- **[SECURITY.md](SECURITY.md)** — como reportar uma vulnerabilidade, e as áreas reais de foco em segurança deste projeto.
- **[SUPPORT.md](SUPPORT.md)** — onde colocar questões e reportar erros.
- **[LICENSE.md](LICENSE.md)** — a licença própria deste projeto.

## 🤝 Contribuir e comunidade

* Antes de um pull request execute `URTC_CI=1 python tools/ci_validate.py`: tem de passar. Veja [CONTRIBUTING.md](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
* O README existe em oito idiomas: uma alteração ao texto faz-se nos oito ficheiros, e as secções partilhadas com outros repositórios são escritas por `tools/readme_sections.py` do URTC-COMMON.
* Uma alteração ao protocolo CAN começa no URTC-COMMON (`spec/can_protocol.json`) e chega a este repositório através da cópia verificada.
* Não descreva como a funcionar numa placa aquilo que só foi compilado.
* Comunique uma vulnerabilidade em privado: [SECURITY.md](SECURITY.md). Perguntas, ideias e relatórios: electrohobby3d@gmail.com ([SUPPORT.md](SUPPORT.md)).

## 👤 AUTOR

**JuanenRac** (Electro Hobby 3D)
📧 electrohobby3d@gmail.com
📺 [youtube.com/@electrohobby3d](https://youtube.com/@electrohobby3d)

## 📜 LICENÇA

O URTC Web Studio é (c) 2026 JuanenRac (Electro Hobby 3D). Este aviso deve
ser incluído em quaisquer distribuições deste projeto ou de trabalhos derivados.

Este projeto é composto por código-fonte e pela sua própria documentação, disponibilizados
sob licenças diferentes - cada uma adequada ao que realmente cobre:

1. O código-fonte (tudo o que está em `src/`, mais a configuração de
   Vite/TypeScript que o compila) está disponível sob a **GNU General Public
   License v3.0 (GPL-3.0-or-later)**. Texto completo em
   https://www.gnu.org/licenses/gpl-3.0.html.

2. A documentação (este README e as suas próprias traduções -
   `README_spa.md`, `README_ita.md`, `README_fra.md`, `README_deu.md`,
   `README_zho.md`, `README_jpn.md`) está
   disponível sob **Creative Commons Attribution-ShareAlike 4.0
   International (CC BY-SA 4.0)**. Texto completo em
   https://creativecommons.org/licenses/by-sa/4.0/.

Esta ferramenta é o complemento, baseado no navegador, do projeto
[URTC (Universal Robot Tool Controller)](https://github.com/JuanenRac/URTC) -
consulte o repositório próprio desse projeto para o firmware da placa, os desenhos
de hardware e a documentação completa do protocolo contra o qual esta ferramenta
foi implementada. O firmware do próprio URTC é GPL-3.0-or-later e os seus desenhos de hardware são
CERN-OHL-S v2; a licença desta ferramenta aqui não se estende a esse projeto
separado, e vice-versa. Existem também duas alternativas nativas de ambiente de trabalho
que cobrem o mesmo terreno: [URTC Flasher](https://github.com/JuanenRac/URTC-FLASHER)
e [URTC Tester](https://github.com/JuanenRac/URTC-TESTER).

Se construir sobre este projeto, tenha em conta a divisão de licenças: as alterações
de código devem manter-se GPL-3.0-or-later, os derivados da documentação devem manter-se CC
BY-SA - cada um com atribuição a este projeto e ao seu autor.

**Separadores Caixa negra, Funções opcionais, Bancada do rack e Vista térmica (novos, verificados apenas com simulações):** o Tester Studio lê o registador de falhas (`0x1A8` / `0x1A9`) e descarrega-o em CSV ou JSON, automaticamente uma vez por cada erro indicado pela placa quando essa opção está ativa; liga as funções opcionais do firmware (`0x1AE` / `0x1AF`, desligadas por defeito, após uma confirmação; atuam após o próximo arranque; um segundo interruptor, `ALLOW_UPDATE_ACTIVE_ACTUATOR`, aceita o fim da atualização de uma placa escrava com uma ferramenta ativa: desligado por defeito, com confirmação e registo no registo de eventos); simula o rack de ferramentas na página, com a identidade de cada cabeça (tipo e número de série); e desenha a imagem de inspeção térmica em falsa cor (uma imagem simulada di-lo). O catálogo de ferramentas vem agora dos perfis de ferramenta partilhados do URTC-COMMON. Nada disto foi experimentado com uma placa real.

**Visualizador da caixa negra (novo, verificado só com testes):** o separador Black Box desenha a temperatura medida e o valor pretendido dos segundos gravados antes do erro, com uma linha onde o indicador de erro aparece pela primeira vez, e abre um registo guardado antes (o ficheiro JSON ou CSV que o próprio separador escreve) sem placa ligada; um ficheiro que não é um registo, tem um valor fora do intervalo ou mais de 67 amostras é recusado com o motivo.

**Cópia sem rede e instalação (novo, verificado só com testes e um navegador):** a compilação escreve um service worker (`sw.js`) e um manifesto de aplicação web; depois da primeira visita por https (ou em localhost) o navegador guarda a página, os seus scripts e o firmware incluído, o cabeçalho diz **Funciona sem rede** e o Studio abre sem ligação (o cabeçalho passa então a dizer **Sem rede**); onde o navegador o oferece, um botão **Instalar** instala o Studio como aplicação. A página e o manifesto do firmware são sempre pedidos primeiro à rede, pelo que quem está ligado recebe os mais recentes; o `version.json` nunca é respondido a partir da cópia; uma versão nova espera que os separadores abertos se fechem antes de assumir. A API do GitHub não é guardada: sem rede não se pode consultar a última release e só se usam as imagens incluídas.

**Contadores térmicos ao longo do tempo (novo, verificado só com testes e uma placa modelada):** no separador Caixa negra os contadores térmicos de toda a vida (`0x1AA` / `0x1AB`) podem ser lidos de novo a cada 10 s, 30 s, 1 min ou 5 min; cada leitura junta-se a um histórico guardado no navegador que desenha as horas do aquecedor e as falhas ao longo do tempo, pode ser descarregado em CSV e limpo; um contador que desce (outra placa) recomeça o histórico.

**Sessão guardada (novo, verificado só com testes e uma placa modelada):** o Monitor de barramento guarda as tramas como um log e um registo que identifica o log pelo seu SHA-256 e pelo seu tamanho, no mesmo formato que o Tester de ambiente de trabalho escreve; **Verificar uma sessão guardada** recebe o registo e o seu log e diz se andam juntos. Mostra que um log não foi editado. Onde o navegador sabe fazer assinaturas Ed25519, o registo leva também uma assinatura feita com uma chave deste navegador (criada na primeira utilização e guardada no navegador): mostra que o registo não foi editado depois de assinado e não diz quem tem a chave. O monitor também pode mostrar só os ID que escrever, ou só as tramas cujos dados mudaram (a taxa e a carga continuam a contar todas as tramas).

**Aviso de versão (novo, verificado só com testes):** a compilação escreve um `version.json` junto da página; a página compilada compara-o uma vez, ao abrir e só com a mesma origem, com a sua própria versão e avisa quando é servida uma superior, com um botão Recarregar. Nada recarrega sozinho, uma versão igual ou anterior não diz nada e um ficheiro em falta ou a falta de rede passam em silêncio.

**PID do aquecedor (no separador Funções opcionais; novo, verificado só com simulações):** o Tester Studio lê o estado do PID do aquecedor do firmware (`0x1B9` / `0x1BA`: os ganhos em vigor, o estado e a saída do último ciclo de controlo), guarda ganhos (de 0 a 600) e inicia ou cancela o autoajuste por relé, que aquece a ponta em torno do ponto de regulação atual do ferro de soldar (100 a 445 C) e guarda os ganhos encontrados. Guardar ganhos e iniciar o autoajuste pedem confirmação, cancelar não; um ganho que não seja um número de 0 a 600 é recusado antes de enviar o que quer que seja. A função tem de ser ativada antes, entre as funções opcionais; nada disto foi experimentado com uma placa real.

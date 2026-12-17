# PRODUCT.md — SlideHub

## 1. Visão Geral

**SlideHub** (`com.saulgabriel.slidehub`) é um aplicativo desktop enxuto, multiplataforma (Windows `.exe` e macOS `.dmg`) e 100% offline para sincronizar o avanço de slides em até 3 computadores simultaneamente durante eventos ao vivo (ligados a uma Matriz HDMI Flexport FX-0809AE).

O controle principal acontece por **1 passador USB físico** conectado ao computador Central, com redundância imediata via **1 Controle Web Mobile** servido localmente na LAN (acessível por iPhone, Android, Mac ou Windows via navegador e QR Code offline).

## 2. Princípios de Produto

- **Simplicidade radical:** um único executável para todas as máquinas; zero dependências de servidores externos ou stacks pesados (não clonar Bitfocus Companion nem VICREO Listener).
- **Confiabilidade em palco:** latência mínima (< 10 ms em LAN cabeada), operação 100% offline, reconexão automática e feedback claro de status/latência por tela.
- **Segurança operacional:** no modo Servidor (Central), o passador USB possui chave explícita **Armado / Pausado** para evitar disparos acidentais quando o operador estiver usando o teclado.

## 3. Fluxo Inicial e Modos de Operação

### 3.1. Tela Inicial de Escolha de Modo
Ao abrir o aplicativo, é exibida uma **tela inicial simples e direta** perguntando qual modo será usado neste computador:
- **Servidor (Central)**
- **Receptor (Tela)**

Comportamentos obrigatórios:
- **Checkbox discreto** para *"Lembrar escolha neste computador"* (salvo localmente para aberturas futuras irem direto ao modo configurado).
- **Troca de modo simplificada:** botão visível e direto no cabeçalho/configurações para voltar à escolha ou alternar entre Servidor e Receptor a qualquer momento, sem reinstalar nem editar arquivos manualmente.

### 3.2. Modo Servidor (Central)
- Sobe servidor HTTP + WebSocket local na mesma porta (100% offline, padrão `47800`).
- Descobre e mantém lista em tempo real dos Receptores conectados, exibindo nome da tela, status e latência (ms).
- Captura globalmente o passador USB físico (`uiohook-napi`) com debounce configurável (padrão `250 ms`), feedback da última tecla capturada e chave **Armado / Pausado** (`B` e `.` disparam `blackout` apenas quando Armado).
- Gera QR Code SVG offline com token aleatório por sessão e serve o **Controle Web Mobile** reserva (com trava anti-toque) para acionamento por celular/tablet na mesma rede local.

### 3.3. Modo Receptor (Tela)
- Conecta automaticamente ao Servidor via descoberta **UDP broadcast** na rede local, oferecendo entrada de IP manual apenas como fallback e reconexão automática se a rede oscilar.
- Opera de forma discreta na bandeja do sistema (system tray) para não atrapalhar o apresentador em tela cheia.
- Injeta apenas as teclas nativas estritamente necessárias (`Right`, `Left`, `B`) em Windows e macOS via `koffi` (`SendInput` / `CGEventPost`), com checagem clara de permissão no macOS (*Acessibilidade / 'Ignorar Proteção do Sistema e dos Apps'* e *Monitoração de Entrada*).

## 4. Não-Objetivos (Out of Scope)

- Sincronização de arquivos de apresentação ou espelhamento de vídeo pela rede.
- Dependência de internet, contas em nuvem ou servidores remotos.
- Instalação de Python, `.venv` ou compiladores nativos no computador do evento.
- Automação genérica de mouse, macros complexas ou captura de tela.

## 5. Critérios de Sucesso

1. Operador instala o mesmo app nos 3–4 PCs do evento e coloca tudo em funcionamento em menos de 2 minutos.
2. Clique no passador USB (ou no Controle Web Mobile) avança/retrocede/escurece os 3 computadores de forma visualmente simultânea.
3. Queda momentânea de rede ou reinício de um Receptor se recupera automaticamente sem intervenção manual no palco.

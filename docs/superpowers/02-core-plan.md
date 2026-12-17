# 02 — Plano do Núcleo Funcional (Pilar 3)

- **Status:** APROVADO — em execução (Fase A em diante).
- **Base:** commit `338490f` (fundação). Leitura obrigatória feita: `PRODUCT.md`, `AGENTS.md`, `01-architecture.md`.
- **Fora de escopo:** polimento visual (shadcn/ui + Coss UI → Pilar 4), empacotamento/assinatura (`.exe`/`.dmg`), auto-update.

## 1. Objetivo e critério de conclusão

Ponta a ponta: passador USB **ou** celular → Servidor → 3 Receptores injetam `Right`/`Left`/`B`, com descoberta automática, latência em ms visível e reconexão sozinha.

Concluído quando:
1. Escolha de modo persiste (checkbox) e dá para trocar de modo sem reiniciar o app.
2. Servidor: HTTP + WS na mesma porta, `mobile.html` servido, QR Code SVG offline, lista de Receptores com latência, captura USB com debounce 250 ms e chave Armado/Pausado, "última tecla" visível.
3. Receptor: acha o Servidor sem digitar IP (UDP), fallback por IP manual, reconecta após queda, injeta só `Right`/`Left`/`B`, tray, checagem de permissão no macOS.
4. Mobile: Próximo / Anterior / Tela Preta + trava anti-toque.
5. Lógica pura 100% coberta por testes com mocks de `ports.ts`; `npm run check` verde; commit local, sem `git push`.

## 2. Decisões que estou tomando (corrija o que discordar)

| # | Decisão | Motivo |
|---|---|---|
| D1 | **Descoberta = UDP broadcast** (`dgram`, zero dependência). **mDNS fica fora desta fase.** | Você pediu "UDP broadcast / mDNS". UDP basta, não exige lib extra e funciona onde multicast é filtrado (APs/switches de evento costumam bloquear mDNS). mDNS pode entrar depois atrás da mesma interface `LanDiscovery`. |
| D2 | Servidor envia *beacon* UDP a cada 1 s (porta UDP `47800`); Receptor escuta, conecta por WS. Beacon carrega `serverId`, `port`, `protocolVersion`. | Porta HTTP/WS pode mudar (se ocupada) sem quebrar descoberta. |
| D3 | Porta HTTP/WS padrão `47800`; se ocupada, tenta as seguintes (até +10). | Evita falha na hora do evento. |
| D4 | Libs: **`ws`** (WebSocket), **`qrcode`** (SVG offline, puro JS), **`koffi`**, **`uiohook-napi`**. Nada mais. | Mínimo viável; `ws` e `qrcode` são JS puro. |
| D5 | **Token de sessão no QR Code** (`/?t=<token aleatório>`). Mobile precisa do token; Receptores não. Token novo a cada início do Servidor. | Impede que qualquer aparelho na rede do evento dispare slides. Custo: se o Servidor reiniciar, reescanear o QR. |
| D6 | Latência = RTT do `ping`/`pong` a cada 2 s por Receptor (mediana das últimas 5 amostras). Meta `< 10 ms` refere-se ao **broadcast** (loop de `send` para todos os sockets, medido em teste), não à rede. | RTT real depende do Wi-Fi/cabo; só o que o código controla é testável. |
| D7 | Broadcast com `socket.send` síncrono em loop, sem `await` entre Receptores; `perMessageDeflate: false`, `TCP_NODELAY`. | Menor skew entre as telas. |
| D8 | Persistência: arquivo JSON em `app.getPath('userData')` via porta `SettingsStore` (testável com fake em memória). Guarda `mode`, `remember`, `debounceMs`, `manualHost`, `startMinimized`. | Sem dependência (`electron-store` desnecessário). |
| D9 | Troca de modo = `ModeController` que faz `stop()` do modo atual (fecha sockets, UDP, hook) antes do `start()` do novo. | Evita porta/hook vazando. |
| D10 | **Permissões macOS (aprovado):** a API checa nativamente **Acessibilidade** (`isTrustedAccessibilityClient`); **Monitoração de Entrada** não tem API de checagem no Electron. O texto orientativo (idêntico nos dois modos) cita: *"Acessibilidade (ou 'Ignorar Proteção do Sistema e dos Apps' nas versões recentes do macOS)"* + *"Monitoração de Entrada"*. | O `libuiohook` usa tap de eventos ativo (pode exigir as duas) e o `CGEventPost` exige Acessibilidade; não há como checar a segunda por código. |
| D11 | O `uiohook-napi` ouve **todas** as teclas, mas só as mapeadas viram comando **e somente com a chave em Armado**; Pausado = nenhuma tecla dispara (o `.` fica livre; a "última tecla" continua aparecendo para testar o passador). | Operador digita normalmente sem disparar nada. |
| D12 | **Aprovado:** tabela do passador: `next`: PageDown, Right · `prev`: PageUp, Left · `blackout`: **`B` e `.`** (ambos enviam `B` aos Receptores). | Muitos passadores usam `.` na tela preta. |

## 3. Questões abertas (respondo com minha sugestão se você só disser "ok")

- ~~Q1~~ Token no QR: **aprovado** (D5).
- ~~Q2~~ `.` e `B` → `blackout` só quando Armado: **aprovado** (D11/D12).
- ~~Q3~~ 5 Revisões: **aprovado** o padrão (1) Requisitos, (2) Qualidade/Código, (3) Testes com evidências reais, (4) Fluxo Real/UI, (5) Segurança/Dados — registrado em `AGENTS.md` §5.
- Ajuste D2: o adaptador UDP emite `onFound` a **cada beacon** (1/s); quem decide conectar é o controlador do Receptor (só conecta se estiver em `searching`). Assim a reconexão após queda funciona com o mesmo `serverId`.

## 4. Arquitetura (arquivos novos em `apps/desktop/src/main/` e `packages/protocol`)

```text
packages/protocol/src/
  index.ts            (+ role no hello, status, receivers[], token, tabela de teclas, beacon UDP)
core (puro, 100% testável com mocks de ports.ts)
  main/core/debounce.ts           createDebouncer(ms, now)
  main/core/key-mapper.ts         tecla do passador -> SlideCommand | null
  main/core/hub.ts                registro de clientes, broadcast, latência, status
  main/core/reconnect.ts          máquina de estado do Receptor (backoff 0.5→1→2→3 s)
  main/core/discovery-codec.ts    encode/decode/validação do beacon
  main/core/mode-controller.ts    start/stop/troca de modo + SettingsStore
  main/core/presenter-service.ts  PresenterCapture + keyMapper + debounce + armed -> hub
adaptadores reais (finos, sem lógica)
  main/adapters/ws-server.ts      http + ws na mesma porta, serve dist/ (mobile.html), token
  main/adapters/ws-client.ts      cliente do Receptor
  main/adapters/udp-discovery.ts  LanDiscovery (dgram)
  main/adapters/uiohook-capture.ts PresenterCapture
  main/adapters/key-injector.ts   KeyInjector (koffi win32/darwin)
  main/adapters/permissions.ts    checagem macOS
  main/adapters/settings-file.ts  SettingsStore
  main/adapters/tray.ts
  main/adapters/network.ts        IP LAN + QR SVG
renderer/  ModePicker, ServerPanel, ReceiverPanel, Header (trocar modo)
mobile/    MobileApp (botões + trava), ws-client do navegador
```

`ports.ts` ganha: `SettingsStore`, `PermissionChecker`, `Clock`, `Transport` (envio/recepção abstrata para o Hub).

## 5. Tarefas (2–5 min cada; TDD: **R**ED → **G**REEN → **F**actor)

> Regra: nenhuma tarefa de adaptador nativo (Fase F/G) começa antes de o "ok" liberar a instalação de `koffi`/`uiohook-napi`.

### Fase A — Protocolo (`packages/protocol`)
- **A1** (R/G) `hello` com `role: receiver|mobile` + `token` opcional; rejeita role inválido.
- **A2** (R/G) `ServerMessage.status` (`receivers[]` com `name`, `latencyMs`, `state`; `armed`; `lastKey`).
- **A3** (R/G) Tabela de teclas do passador + `mapPresenterKey(code)`; teclas fora da tabela → `null`.
- **A4** (R/G) Beacon UDP (`encodeBeacon`/`decodeBeacon`), rejeita lixo, versão diferente e tamanho > 512 B.

### Fase B — Núcleo do Servidor (puro)
- **B1** (R/G) `createDebouncer`: 2º disparo < 250 ms descartado; ≥ 250 ms passa; relógio fake.
- **B2** (R/G) `Hub.broadcast`: 3 Transports fake recebem o mesmo `seq`; Transport que lança erro não bloqueia os outros.
- **B3** (R/G) `Hub`: `seq` monotônico; comando de mobile sem token válido é rejeitado.
- **B4** (R/G) `Hub` latência: `ping`/`pong` com clock fake → mediana das últimas 5 amostras.
- **B5** (R/G) `Hub`: cliente sem `pong` em 3 ciclos → marcado `offline` e removido.
- **B6** (R/G) `PresenterService`: desarmado não envia; armado envia; atualiza `lastKey` sempre (inclusive desarmado, para testar o passador).
- **B7** (F) Refatorar duplicações B1–B6; medir no teste que broadcast para 3 fakes < 10 ms.

### Fase C — Núcleo do Receptor (puro)
- **C1** (R/G) `ReconnectMachine`: `searching → connecting → online`; queda → `searching` com backoff.
- **C2** (R/G) Fallback: sem beacon em 5 s e `manualHost` definido → tenta IP manual.
- **C3** (R/G) Comando recebido chama `KeyInjector.press` com a tecla certa; `seq` repetido/antigo é ignorado (idempotência).
- **C4** (R/G) Mensagem inválida (zod) é descartada sem derrubar a conexão.
- **C5** (R/G) Servidor com `protocolVersion` diferente → estado `incompatible` com mensagem clara.

### Fase D — Modo, persistência e descoberta
- **D1** (R/G) `ModeController`: `remember=true` salva e abre direto; `false` não salva; troca de modo chama `stop()` antes de `start()`.
- **D2** (R/G) `LanDiscovery` com fake UDP: Servidor anuncia a cada 1 s; Receptor emite `onFound` uma vez por `serverId`; para ao `stop`.
- **D3** (G) Adaptador `udp-discovery.ts` (`dgram`, `SO_REUSEADDR`, broadcast `255.255.255.255` + broadcast da sub-rede); teste de integração em `127.0.0.1`.

### Fase E — Transporte real e Mobile
- **E1** (R/G) `ws-server.ts`: teste de integração real em porta efêmera — GET `/mobile.html` 200 + upgrade WS na mesma porta.
- **E2** (R/G) Porta ocupada → usa a próxima livre e reporta a porta efetiva.
- **E3** (R/G) `network.ts`: escolhe IPv4 privado não-virtual; `qr.ts` gera SVG que contém o URL com token (sem rede).
- **E4** (G) `ws-client.ts` do Receptor ligado à `ReconnectMachine`; integração: Servidor real + 2 clientes recebem `next` quase simultâneo.
- **E5** (R/G) `mobile/controller.ts` (lógica pura): trava anti-toque (segurar 1 s para destravar, re-trava após 10 s), reconexão automática.
- **E6** (G) `MobileApp.tsx`: 3 botões grandes + indicador de conexão + cadeado.

### Fase F — Captura USB e UI do Servidor *(após "ok" → instala `uiohook-napi`, `ws`, `qrcode`)*
- **F1** (G) `uiohook-capture.ts` implementa `PresenterCapture` (`start/stop/setArmed`), rebuild/`asarUnpack` verificados.
- **F2** (G) `permissions.ts` (darwin): Monitoração de Entrada com instrução clara se negada; no Windows sempre OK.
- **F3** (G) `ServerPanel`: URL + QR, lista de Receptores (nome, estado, ms), chave Armado/Pausado, "Última tecla", campo de debounce.

### Fase G — Injeção nativa e UI do Receptor *(após "ok" → instala `koffi`)*
- **G1** (R/G) `buildInputs(key)` puro: sequência down/up com VK corretos (`0x27`, `0x25`, `0x42`; setas com `KEYEVENTF_EXTENDEDKEY`), tamanho do struct `INPUT` (40 B x64) — testável em qualquer SO.
- **G2** (G) `key-injector.ts` win32 via `koffi` (`SendInput`).
- **G3** (G) `key-injector.ts` darwin via `koffi` (`CGEventCreateKeyboardEvent` + `CGEventPost`; keycodes `124`/`123`/`11`).
- **G4** (R/G) Recusa qualquer tecla fora de `Right|Left|B` (teste de segurança).
- **G5** (G) `permissions.ts` darwin: `systemPreferences.isTrustedAccessibilityClient(true)`; botão "Abrir Ajustes".
- **G6** (G) `tray.ts` + "minimizar para bandeja" + `startMinimized`; `ReceiverPanel` (status, IP manual como fallback, botão **Testar tecla**).

### Fase H — Integração, seletor e fechamento
- **H1** (G) IPC tipado no `preload` (`getSettings`, `setMode`, `serverStatus` evento, `setArmed`, `setDebounce`, `testKey`) com validação zod no main.
- **H2** (G) `ModePicker` + `Header` com **Trocar de modo** + checkbox discreto.
- **H3** (G) Ligar `ModeController` ao `main/index.ts`, encerramento limpo (`before-quit`).
- **H4** (G) Teste E2E em processo: Servidor + 3 Receptores com `KeyInjector` fake; passador fake → 3 injeções; queda de 1 Receptor → reconecta.
- **H5** Atualizar `README.md`, `PRODUCT.md`, `01-architecture.md` (decisões D1–D12).

## 6. As 5 Revisões Obrigatórias (proposta — Q3)

Antes do commit, em ordem, todas verdes e registradas no relatório final:
Padrão aprovado (ver `AGENTS.md` §5): (1) Requisitos, (2) Qualidade/Código, (3) Testes com evidências reais, (4) Fluxo Real/UI, (5) Segurança/Dados.

## 7. Riscos e o que NÃO consigo validar aqui

- **Windows `SendInput` e passador USB físico:** estou em macOS; Windows fica coberto só por `G1` (puro) + revisão de código. **Você precisa testar num PC Windows** antes do evento.
- **Permissões macOS** exigem clique manual do usuário; testo o fluxo, não consigo concedê-las por você.
- **Rede de evento:** AP/switch com *client isolation* bloqueia tudo (broadcast e WS); o fallback por IP manual não resolve isso. Documentar no README.
- `typecheck` hoje **não cobre arquivos `*.test.ts`** de `main` (`tsconfig.main.json` os exclui) → incluir tarefa de ajuste do config na Fase B.
- `npm audit` acusa 28 vulnerabilidades em dependências de build (`electron-builder` etc.); não tocar nesta fase, só registrar.

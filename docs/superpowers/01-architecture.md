# 01 — Arquitetura do SlideHub

- **Projeto:** SlideHub (`com.saulgabriel.slidehub`)
- **Mantenedor:** `saulgabriel`
- **Status:** Núcleo funcional implementado (Pilar 3)

## 1. Visão Arquitetural

O SlideHub é um monorepo `npm` enxuto composto por dois workspaces:

1. **`packages/protocol`**: contrato compartilhado em TypeScript com validação em runtime via **Zod**. Define os tipos de comandos de slide (`next`, `prev`, `blackout`), handshake/registro de receptores, ping/pong de latência e estado do servidor.
2. **`apps/desktop`**: aplicativo único em **Electron + Vite + React + TypeScript + Tailwind CSS** (preparado para componentes estilo `shadcn/ui` / `Coss UI` com Radix Primitives), que também empacota o bundle leve do **Controle Web Mobile** (`mobile.html`).

```text
[ Passador USB ] ──(uiohook-napi)──┐
                                   ▼
[ Celular / LAN ] ─(HTTP+WS)─► [ Servidor (Central) ]
                                   │ (WebSocket LAN + mDNS/UDP)
                    ┌──────────────┼──────────────┐
                    ▼              ▼              ▼
             [ Receptor 1 ] [ Receptor 2 ] [ Receptor 3 ]
             (koffi -> OS)  (koffi -> OS)  (koffi -> OS)
```

## 2. Decisões Técnicas Fechadas

| Área | Decisão | Justificativa |
| :--- | :--- | :--- |
| **Injeção de tecla nativa** | `koffi` (`user32.dll` `SendInput` no Windows; `CoreGraphics` `CGEventPost` no macOS) | Binários N-API pré-compilados, latência `< 1 ms`, sem Python/`node-gyp` no empacotamento, controle exato apenas sobre `Right`, `Left` e `B`. |
| **Captura global USB** | `uiohook-napi` + chave **Armado / Pausado** na UI | Captura confiável de teclas soltas sem modificador (`PageDown`, `PageUp`, `Right`, `Left`, `B`, `.`) em Win/macOS sem depender de Python/`.venv`. |
| **Validação do protocolo** | `zod` em `packages/protocol` | Validação estrita na fronteira WebSocket/IPC com inferência direta de tipos TypeScript. |
| **Transporte local** | Servidor HTTP + WebSocket na mesma porta | Simplifica firewall local, QR Code e serve o `mobile.html` offline sem serviços extras. |
| **Descoberta na LAN** | mDNS / UDP broadcast + fallback de IP manual | Conexão zero-config na rede do evento com plano B imediato caso multicast esteja bloqueado. |
| **Segurança Electron** | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` | Isolamento completo entre Renderer e Node/SO; comunicação estrita via `preload.ts`. |

> **Nota de faseamento:** Na fundação técnica, apenas interfaces e contratos são definidos. Os binários nativos (`koffi`, `uiohook-napi`) serão instalados nas respectivas fases de implementação das features, mantendo o `asarUnpack` previsto em `electron-builder.yml`.

## 3. Fluxo de Inicialização e Alternância de Modo

1. Ao iniciar o app, o Renderer verifica se existe um modo salvo localmente (`server` ou `receiver`).
2. Se não houver preferência salva, exibe a **tela inicial simples e direta** com duas opções claras:
   - **Servidor (Central)**
   - **Receptor (Tela)**
   - Checkbox discreto: *"Lembrar escolha neste computador"*.
3. Em qualquer modo ativo, o cabeçalho/configurações mantém um botão direto para **Trocar de modo** (limpando/substituindo a escolha atual e encerrando de forma limpa os recursos do modo anterior antes de iniciar o novo).

## 4. Desacoplamento para Testabilidade (TDD)

No processo principal (`apps/desktop/src/main/`), toda interação com hardware/SO ficará atrás de interfaces enxutas:
- `KeyInjector`: `press(key: SlideKey): Promise<void>`
- `PresenterCapture`: `start(onKey) / stop() / setArmed(boolean)`
- `LanDiscovery`: `advertise() / discover()`

Isso permite testar regras de debounce, roteamento de comandos, reconexão e estado da aplicação em **Vitest** com 100% de determinismo, sem depender de passador USB físico nem de permissões de Acessibilidade durante o CI.

## 5. Estrutura de Pastas

```text
slides/
├── package.json
├── tsconfig.base.json
├── eslint.config.mjs
├── .gitignore
├── README.md
├── PRODUCT.md
├── AGENTS.md
├── docs/superpowers/01-architecture.md
├── packages/
│   └── protocol/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           └── index.test.ts
└── apps/
    └── desktop/
        ├── package.json
        ├── tsconfig.json
        ├── tsconfig.main.json
        ├── vite.config.ts
        ├── electron-builder.yml
        ├── index.html
        ├── mobile.html
        └── src/
            ├── main/
            ├── preload/
            ├── renderer/
            └── mobile/
```

## 6. Portões de Qualidade

O comando raiz `npm run check` valida todos os portões obrigatórios:
1. `npm run typecheck` — `tsc --noEmit` em `packages/protocol` e `apps/desktop` (renderer + main/preload).
2. `npm run lint` — ESLint flat config com `--max-warnings=0`.
3. `npm run test` — Vitest em todos os workspaces.
4. `npm run build` — Build de `packages/protocol` (TS -> `dist/`) + `apps/desktop` (Vite renderer/mobile + Electron main/preload).

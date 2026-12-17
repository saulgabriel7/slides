# SlideHub

Aplicativo desktop leve e multiplataforma (Windows `.exe` e macOS `.dmg`) para sincronizar o avanço de slides em múltiplos computadores simultaneamente durante eventos ao vivo (ex.: 3 telas conectadas a uma Matriz HDMI Flexport FX-0809AE).

- **App ID:** `com.saulgabriel.slidehub`
- **Autor / Namespace:** `saulgabriel`
- **Operação:** 100% offline em rede local (LAN), sem servidores externos.

## Modos de Operação (App Único)

Ao abrir o aplicativo, uma tela inicial direta permite escolher o papel da máquina (com opção de lembrar a escolha neste PC e botão para alternar depois no cabeçalho/configurações):

1. **Servidor (Central):** sobe servidor WebSocket + HTTP local na mesma porta, recebe/monitora os Receptores com latência em `ms`, captura o passador USB físico com debounce (chave **Armado / Pausado**) e serve o **Controle Web Mobile** reserva + QR Code offline.
2. **Receptor (Tela):** descobre o Servidor automaticamente na LAN (mDNS/UDP broadcast, com IP manual como fallback), permanece discreto na bandeja do sistema e injeta apenas as teclas nativas necessárias (`Right`, `Left`, `B`) em Windows e macOS.

## Estrutura do Monorepo

```text
slides/
├── packages/
│   └── protocol/       # Contrato TypeScript + validação Zod (mensagens WS/IPC)
├── apps/
│   └── desktop/        # Electron (seguro) + Vite + React + Tailwind + Controle Web Mobile
└── docs/
    └── superpowers/    # Documentação técnica e planos vivos
```

## Scripts Principais

```bash
npm install
npm run check       # Executa typecheck, lint, test e build
npm run typecheck   # tsc --noEmit em todos os workspaces
npm run lint        # ESLint (zero warnings)
npm run test        # Vitest em todos os workspaces
npm run build       # Build de packages/protocol e apps/desktop
```

## Documentação Viva

- [PRODUCT.md](PRODUCT.md) — Visão de produto, casos de uso, requisitos e escopo.
- [AGENTS.md](AGENTS.md) — Regras permanentes de engenharia e fluxo de trabalho.
- [docs/superpowers/01-architecture.md](docs/superpowers/01-architecture.md) — Arquitetura, decisões técnicas e portões de qualidade.

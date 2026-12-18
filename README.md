# SlideHub

Aplicativo desktop leve e multiplataforma (Windows `.exe` e macOS `.dmg`) para sincronizar o avanço de slides em múltiplos computadores simultaneamente durante eventos ao vivo (ex.: 3 telas conectadas a uma Matriz HDMI Flexport FX-0809AE).

- **App ID:** `com.saulgabriel.slidehub`
- **Autor / Namespace:** `saulgabriel`
- **Repositório:** `https://github.com/saulgabriel7/slides`
- **Operação:** 100% offline em rede local (LAN), sem servidores externos.

## Modos de Operação (App Único)

Um único instalador serve para todas as máquinas. Ao abrir o SlideHub, escolha o papel do computador (com opção de lembrar a escolha e botão **Trocar modo** no cabeçalho):

1. **Servidor (Central):** sobe servidor HTTP + WebSocket na mesma porta (padrão `47800`, com fallback automático até `+10`), monitora os Receptores com latência em `ms`, captura o passador USB físico (`PageDown`/`Right`/`Enter`, `PageUp`/`Left`, `B` e `.`) com debounce configurável (padrão `250 ms`), chave **Armado / Pausado**, **Inverter avançar/voltar**, modo **Testar passador** e **Controle Web Mobile** com QR Code SVG offline e token aleatório por sessão.
2. **Receptor (Tela):** descobre o Servidor automaticamente na LAN via **UDP broadcast** (com IP manual apenas como fallback e reconexão automática), opera discretamente na bandeja do sistema e injeta exclusivamente as teclas nativas `Right`, `Left` e `B` em Windows (`SendInput`) e macOS (`CGEventPost`).

---

## Download e Instalação

Baixe o instalador da última release em **GitHub Releases** (`https://github.com/saulgabriel7/slides/releases`) e, se desejar, confira a integridade com `SHA256SUMS.txt`:

- **Windows:** execute o instalador `.exe` (NSIS) e siga o assistente.
- **macOS:** abra o arquivo `.dmg` e arraste **SlideHub** para a pasta **Aplicativos**.

### Permissões na Primeira Abertura

Como os instaladores de CI são gerados sem certificado pago de assinatura de código (`CSC_IDENTITY_AUTO_DISCOVERY=false`), libere o aplicativo na primeira execução:

#### macOS
1. **Gatekeeper:** clique com o botão direito em **SlideHub → Abrir** (ou em *Ajustes do Sistema → Privacidade e Segurança → Abrir Mesmo Assim*).
2. **Monitoração de Entrada** *(obrigatório no Servidor para capturar o passador USB)*: habilite o SlideHub em *Ajustes do Sistema → Privacidade e Segurança → Monitoração de Entrada*.
3. **Acessibilidade** *(obrigatório no Receptor para injetar `Right`/`Left`/`B`)*: habilite o SlideHub em *Ajustes do Sistema → Privacidade e Segurança → Acessibilidade* (em versões recentes do macOS pode aparecer junto com *"Ignorar Proteção do Sistema e dos Apps"*). O banner no app abre o painel direto.

#### Windows
1. **SmartScreen:** na tela *"O Windows protegeu o computador"*, clique em **Mais informações → Executar assim mesmo**.
2. **Firewall do Windows:** ao abrir o modo Servidor ou Receptor pela primeira vez, permita acesso em **Redes Privadas** (necessário para HTTP/WS e descoberta UDP na porta `47800`).
3. **Privilégio do app de slides:** rode o PowerPoint/navegador no mesmo nível de usuário do SlideHub (sem "Executar como Administrador"), pois o Windows bloqueia `SendInput` de processos padrão para janelas elevadas.

> **Aviso importante — validação em Windows real:** o desenvolvimento e os testes manuais em hardware real foram conduzidos no macOS. **Antes do primeiro evento ao vivo, valide a injeção de teclas (`SendInput`) em uma máquina Windows real** usando os botões *Testar Left / Right / B* no modo Receptor com o PowerPoint/Google Slides em tela cheia.

---

## Checklist de 5 Minutos Antes do Evento

1. **Rede LAN:** conecte o Servidor e os 3 Receptores na **mesma rede local** (preferencialmente cabo Ethernet). Evite Wi-Fi corporativo/público com *client isolation* (isolamento de clientes), que bloqueia comunicação direta entre dispositivos mesmo via IP manual.
2. **Receptores online:** abra o SlideHub em modo **Receptor** nos computadores de projeção e confirme no Servidor que todas as telas aparecem **online** com latência baixa (`< 10 ms`). Faça um teste rápido com **Testar teclas** e minimize os Receptores para a bandeja.
3. **Passador USB:** plugue o receptor USB no Servidor, confirme o indicador **USB conectado** (se houver mais de 1 dispositivo USB, selecione o passador no seletor *Receptor*) e clique em **Testar passador**. Pressione todos os botões para validar `Próximo`, `Anterior` e `Tela preta` sem mover os slides — se as setas estiverem trocadas, ative **Inverter avançar/voltar**.
4. **Celular de backup:** escaneie o **QR Code** no celular de reserva (no mesmo Wi-Fi sem *client isolation*), segure o botão por `1 s` para destravar e confirme a conexão (`1 celular conectado` no Servidor).
5. **Armar no palco:** clique em **Encerrar teste** e ative a chave do **Passador USB** para **Armado** apenas quando os slides estiverem posicionados para início.

---

## Como Gerar uma Nova Versão (CI/CD)

A esteira em [.github/workflows/build-installers.yml](.github/workflows/build-installers.yml) executa `npm run check` em todo Pull Request para `main`, compila os instaladores `.exe` e `.dmg` sob demanda (`workflow_dispatch`) e publica automaticamente uma **GitHub Release** com `.exe`, `.dmg` e `SHA256SUMS.txt` sempre que uma tag `v*` é enviada:

```bash
git tag v1.0.0 && git push origin main --tags
```

Para gerar os instaladores sem publicar Release, acesse **Actions → Build Installers → Run workflow** no GitHub e baixe os artifacts gerados.

---

## Estrutura do Monorepo e Scripts

```text
slides/
├── .github/workflows/
│   └── build-installers.yml  # CI/CD: check, build (.exe/.dmg) e GitHub Release
├── packages/
│   └── protocol/             # Contrato TypeScript + validação Zod (mensagens WS/IPC)
├── apps/
│   └── desktop/              # Electron (seguro) + Vite + React + Tailwind + Controle Web Mobile
└── docs/
    └── superpowers/          # Documentação técnica e planos vivos
```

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

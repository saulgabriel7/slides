# DESIGN.md — Reference Lock do SlideHub (Estilo Slush)

- **Produto:** SlideHub (`com.saulgabriel.slidehub`)
- **Direção Visual:** *Inflatable Sticker Universe on Pastel Paper* (Slush), adaptado proporcionalmente para um aplicativo desktop operacional ao vivo.
- **Princípio Absoluto:** **ZERO `box-shadow`** e **ZERO gradientes** em todo o aplicativo. Toda elevação, separação e hierarquia vêm exclusivamente de blocos de cor sólida + **bordas `1px solid #000000`** (efeito *hand-cut*).

---

## 1. Paleta de Cores (Tokens Oficiais)

| Token CSS | Hex | Uso Obrigatório |
| :--- | :--- | :--- |
| `--color-carbon` | `#000000` | Texto principal, **todas** as bordas `1px solid`, fundo de botão CTA primário |
| `--color-paper-white` | `#ffffff` | Superfície dos cards, fundo de botões secundários, texto sobre `#000000` e `#5c4ade` |
| `--color-sky-wash` | `#dceeff` | Fundo principal da janela e áreas de destaque amplas |
| `--color-concrete-gray` | `#cccccc` | Superfícies desabilitadas e controles inativos |
| `--color-soft-mist` | `#e9e9e9` | Superfícies neutras sutis (linhas internas, estado vazio, chips neutros) |
| `--color-electric-blue` | `#4da2ff` | Detalhe decorativo de marca — **NUNCA** usar em botões CTA |
| `--color-mint-pop` | `#55db9c` | Sticker/tag de status conectado / passador armado (`1px solid #000000`) |
| `--color-lavender` | `#e9ccff` | Superfície de destaque do bloco **Passador USB** e tags de modo |
| `--color-sunburst` | `#ffd731` | Atenção, pausado e aviso de permissão no macOS (`1px solid #000000`) |
| `--color-ember` | `#fb4903` | Erro crítico ou desconexão ativa (`1px solid #000000`) |
| `--color-voltage-violet` | `#5c4ade` | Cor oficial exclusiva do **Card de QR Code** (Controle pelo celular) |

**Regras de cor:**
- Nunca usar `#4da2ff` (`electric-blue`) em botões CTA.
- Nunca aplicar gradientes ou sombras (`shadow-*`).
- Sempre manter contraste legível (`#000000` sobre pastéis/branco; `#ffffff` sobre `#000000` e `#5c4ade`).

---

## 2. Tipografia (100% Offline — Zero CDN)

- **Display (`--font-display`):** `Bowlby One` (`@fontsource/bowlby-one`), peso `400/700`, `line-height: 0.88`, `letter-spacing: -0.02em`. Uso restrito ao título de impacto da tela inicial e wordmark.
- **UI & Corpo (`--font-sans`):** `Plus Jakarta Sans` (`@fontsource/plus-jakarta-sans`), pesos `500` (corpo/labels) e `700` (títulos/botões/pills):
  - Corpo: `letter-spacing: -0.01em`
  - Botões e pills: `letter-spacing: 0.03em`
  - Números operacionais (IPs, portas, debounce e latência em `ms`): `font-variant-numeric: tabular-nums` (`tabular-nums`).

---

## 3. Geometria, Raios e Bordas

- **Borda padrão universal:** `1px solid #000000` em cards, botões, pills, inputs, switches e placa do QR Code.
- **Botões, pills, badges e switches:** `rounded-full` (`9999px`).
- **Cards principais:** `20px` (`rounded-[20px]`) a `24px` (`rounded-[24px]`). Nunca usar cantos menores que `16px` em cards ou botões.
- **Proibido:** bordas tracejadas (`border-dashed`), card aninhado dentro de vários cards, e "sopa de badges".

---

## 4. Botões (Regra Rígida)

- **CTA Primário (máximo 1 por bloco — ex.: `Próximo`, `Abrir Servidor`):**
  - Fundo `#000000`, texto `#ffffff`, `rounded-full`, `border border-black`, sem sombra.
- **Botão Secundário (ex.: `Anterior`, `Tela preta`, `Trocar modo`, `Copiar link`):**
  - Fundo `#ffffff`, texto `#000000`, `rounded-full`, `border border-black`, hover sutil em `#e9e9e9`, sem sombra.

---

## 5. Componentes Signature

1. **Header (`~52px`):** barra limpa em `#ffffff` com `border-b border-black`, ícone oficial circular do SlideHub (`border border-black`), wordmark `SlideHub`, pill de status (`0/3 telas` com dot `#55db9c`/`#ffd731` contornado em preto) e botão pill `Trocar modo`.
2. **Card de QR Code (QR Download Card):** card `20px` radius com fundo `#5c4ade` (`voltage-violet`) e `border border-black`. Placa branca quadrada (`#ffffff`, `border border-black`, `rounded-[14px]`) exibindo o QR SVG offline de um lado; título branco bold, endereço compacto em `tabular-nums` e botão pill branco `Copiar link` (feedback `Copiado!`) do outro.
3. **Bloco Passador USB:** card `20px` radius em `#e9ccff` (`lavender`) com `border border-black`, switch acessível (`@radix-ui/react-switch`) para **Armado / Pausado**, indicador discreto da última tecla capturada e ajuste enxuto de debounce (`ms`).
4. **Lista de Telas Conectadas:** card `24px` radius em `#ffffff` com `border border-black`, linhas limpas (`divide-y divide-black/15`) exibindo status dot (`8px`, `border border-black`), nome da tela, tag de SO (`macOS`/`Windows`) e latência em `ms` (`tabular-nums`). Estado vazio acolhedor em `#e9e9e9` explicando em 1 frase como conectar os outros computadores.

---

## 6. Microcopy Humana

- Direta, curta e em português natural de palco.
- Evitar jargão artificial (*"Telemetria"*, *"Rack"*, *"Deck"*, *"Hub Engine"*).
- Preferir: **"Telas conectadas"**, **"Passador USB"**, **"Controle pelo celular"**, **"Trocar modo"**, **"Pronto para avançar"**, **"Pausado — teclado livre"**.

# DESIGN.md — Reference Lock do SlideHub (`shadcn/ui — Clinical Blueprint`)

- **Produto:** SlideHub (`com.saulgabriel.slidehub`)
- **Direção Visual:** `shadcn/ui — clinical blueprint on frosted paper` (tema claro monocromático, calmo, técnico e sem ruído visual para operação de eventos ao vivo).
- **Exceção funcional (palco):** o Controle Web Mobile (`mobile.html`) adota a mesma linguagem geométrica (`18px`/`24px`, tipografia Geist) em superfície neutra escura `#0a0a0a` com botão `Próximo` branco `#ffffff` para evitar ofuscamento na plateia.

---

## 1. Paleta de Cores (Tokens Oficiais)

| Token CSS | Hex | Uso Obrigatório |
| :--- | :--- | :--- |
| `--color-canvas` | `#f5f5f5` | Fundo da janela, botões secundários ghost e inputs em repouso |
| `--color-paper` | `#ffffff` | Superfície dos cards e popovers |
| `--color-surface-alt` | `#fafafa` | Header superior e superfícies internas sutis (estado vazio) |
| `--color-ink` | `#0a0a0a` | Texto principal, headings, botão primário preenchido (texto `#fafafa`), ícones |
| `--color-ink-soft` | `#171717` | Badges sólidos e texto secundário forte |
| `--color-mid-gray` | `#737373` | Texto auxiliar, rótulos, ícones em repouso |
| `--color-hairline` | `#e5e5e5` | Bordas `1px solid #e5e5e5` de cards, divisores e botões outline |
| `--color-ember` | `#e7000b` | **Exclusivamente** erro real, permissão pendente crítica ou ação destrutiva (nunca decorativo) |

**Regras de cor:**
- Zero cores pastel, zero lilás/roxo/amarelo gritante, zero bordas pretas pesadas e zero gradientes.
- Indicadores de status são discretos (`8px` dot): `#10b981` conectado/armado, `#a3a3a3` neutro/pausado, `#e7000b` desconectado/erro.

---

## 2. Tipografia (100% Offline — Zero CDN)

- **UI & Headings (`--font-sans`):** `Geist Sans` (`@fontsource/geist-sans`), pesos `400`, `500` e `600`.
  - Títulos: `tracking-[-0.025em]`, `font-semibold`.
  - Corpo padrão: `14px` (`text-sm`), peso `400`.
- **Números Operacionais (`tabular-nums`):** IPs, portas, latências em `ms` e debounce usam `font-mono tabular-nums`.

---

## 3. Raios e Elevação

- **Cards (`rounded-[24px]`):** `background: #ffffff`, `border: 1px solid #e5e5e5`, `padding: 20px`, sombra sutil:
  ```css
  box-shadow: 0 0 0 1px rgba(23, 23, 23, 0.05), 0 1px 3px rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1);
  ```
- **Botões, inputs e badges:** `rounded-[18px]` (geometria pill).
- **Elementos internos aninhados:** `rounded-[10px]`.

---

## 4. Botões (Sem Sombra)

- **Primário preenchido:** fundo `#0a0a0a`, texto `#fafafa`, sem borda (`hover:bg-[#171717]`).
- **Secundário ghost:** fundo `#f5f5f5`, texto `#0a0a0a`, sem borda (`hover:bg-[#e5e5e5]`).
- **Outline:** fundo `transparent`, texto `#0a0a0a`, borda `1px solid #e5e5e5` (`hover:bg-[#f5f5f5]`).

---

## 5. Layout e Aproveitamento de Tela (Janela `980×680`, mín. `760×540`)

1. **Header (`52px`):** `#fafafa`, borda inferior `1px solid #e5e5e5`, ícone oficial do SlideHub + `SlideHub`, badge soft `#f5f5f5` com status (`0/3 telas` ou `Receptor`) e botão outline `Trocar modo`.
2. **PermissionBanner:** compacto em 1 linha horizontal (`#ffffff`, `border #e5e5e5`, ícone discreto em `#e7000b`, ações `Abrir Ajustes` e `Verificar`).
3. **ModePicker:** centrado sobre `#f5f5f5`, 2 cards `#ffffff` (`24px`, `1px solid #e5e5e5`) lado a lado e checkbox limpo abaixo.
4. **ServerPanel (Grid 2 colunas a partir de `760px`, sem scroll):**
   - Esquerda (~58%): **Telas conectadas** + **Controles rápidos** (`Anterior`, `Próximo` em destaque `#0a0a0a`, `Tela preta`).
   - Direita (~42%): **Passador USB** (switch + última tecla + debounce) + **Controle pelo celular** (QR Code nítido + URL truncada + botão `Copiar link`).
5. **ReceiverPanel:** mesmo padrão `#f5f5f5` / cards `#ffffff` (`24px`), compacto e direto, com IP manual recolhível/discreto.
6. **MobileApp:** tema escuro neutro `#0a0a0a` com botão `Próximo` `#ffffff` (`#0a0a0a` ink), raios `18px`/`24px` e trava anti-toque discreta.

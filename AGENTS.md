# AGENTS.md — Regras Permanentes do Projeto SlideHub

Estas regras aplicam-se a qualquer agente ou contribuidor trabalhando neste repositório.

## 1. Fluxo Obrigatório de Trabalho

- **`superpowers:brainstorming` obrigatório:** antes de criar novas features, alterar comportamentos relevantes ou tomar decisões arquiteturais, alinhar contexto, objetivo, restrições, alternativas e critérios de conclusão usando a skill de brainstorming.
- **Nunca simular skills ausentes:** se uma skill solicitada não estiver disponível no ambiente, informar claramente ao usuário e não fingir sua execução.
- **TDD estrito (RED → GREEN → REFACTOR):** para toda regra de negócio, protocolo, adaptador testável ou bugfix:
  1. Escrever primeiro um teste que falhe reproduzindo o comportamento esperado (RED).
  2. Implementar o mínimo necessário para o teste passar (GREEN).
  3. Refatorar mantendo todos os testes verdes (REFACTOR).
- **Separação Execução vs. Revisão:** não misturar implementação com validação superficial. Ao concluir uma etapa, executar todos os portões de qualidade (`npm run check`) e revisar o diff com olhar crítico (segurança, contratos, simplicidade e aderência ao escopo).

## 2. Identidade e Metadados

- **Nunca associar metadados a terceiros:** usar sempre `saulgabriel` como autor/namespace e `com.saulgabriel.slidehub` como `appId`.
- Não incluir credenciais, tokens, URLs internas ou referências a terceiros em código, documentação ou histórico Git.

## 3. Restrições Técnicas Permanentes

- **Monorepo `npm` puro:** utilizar exclusivamente `npm` workspaces (nunca misturar Yarn ou pnpm).
- **Segurança Electron inegociável:** manter sempre `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` e expor apenas APIs tipadas mínimas no `preload`.
- **Zero servidores externos pesados:** não clonar ou incorporar suites externas completas (ex.: Bitfocus Companion, VICREO Listener).
- **Sem Python/`.venv` no PC do evento:** bibliotecas nativas devem usar binários pré-compilados N-API (`koffi`, `uiohook-napi`).
- **Escopo enxuto de teclas:** injetar exclusivamente `Right`, `Left` e `B` nos Receptores.

## 4. Portões de Qualidade Obrigatórios

Nenhum commit deve ser considerado pronto sem passagem limpa (0 erros, 0 warnings) de:

```bash
npm run check
```

Que executa em sequência:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm run lint` (`eslint`)
3. `npm run test` (`vitest`)
4. `npm run build` (build completo dos workspaces)

## 5. As 5 Revisões Obrigatórias (antes de cada commit de feature)

Executar em ordem e registrar o resultado/evidência de cada uma no relatório final:

1. **Requisitos:** confrontar o diff com `PRODUCT.md` e com o plano vigente em `docs/superpowers/`; nada faltando, nada fora do escopo.
2. **Qualidade/Código:** `npm run check` completo verde (0 erros, 0 warnings); revisão crítica do diff (simplicidade, contratos de `ports.ts`, sem código morto).
3. **Testes com evidências reais:** testes escritos antes (RED→GREEN); integração com rede real (HTTP/WS/UDP em `127.0.0.1`) e saída de teste colada como evidência; declarar explicitamente o que **não** pôde ser testado (ex.: Windows, hardware USB).
4. **Fluxo Real/UI:** executar o app/build de verdade (Servidor + Receptor, `mobile.html` via HTTP) e verificar o fluxo ponta a ponta, não apenas testes unitários.
5. **Segurança/Dados:** Electron (`contextIsolation`/`nodeIntegration`/`sandbox`), validação `zod` de toda entrada de rede/IPC, token da sessão no mobile, apenas `Right`/`Left`/`B` injetáveis, proteção contra path traversal, nenhum segredo/metadado de terceiros em código, logs ou Git.

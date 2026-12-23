# Clique direto no mapa — plano

Desenho: `../specs/2026-12-23-clique-direto-no-mapa-design.md`. Execução direta, na mesma sessão. Compatível com Foundry 13 e 14; sem dependência nova.

- [x] `core.mjs`: `LABEL_MODES` (inclui `explored`), `showsLabel()`, padrões novos, `SCHEMA = 3`, `migrateConfig()`. Teste: `core.test.mjs`.
- [x] `layer.mjs`: gestos, pincéis, etiqueta clicável, destaque, prévia da opacidade. Teste: `layer.test.mjs`.
- [x] `notes.mjs` + `templates/notes.hbs`: janela de notas. Teste: `notes.test.mjs`.
- [x] `opacity.mjs`: controle de opacidade.
- [x] `main.mjs`, `app.mjs`, `scene-config.mjs`: ligação, migração e rótulos.
- [x] Documentação e conferência visual com PIXI real.

Riscos cobertos por teste: arrastar com o direito não libera; soltar fora não libera; cliques rápidos em sequência; clique no número não bloqueia; rascunho da nota sobrevive a atualizações; jogador não altera nada.

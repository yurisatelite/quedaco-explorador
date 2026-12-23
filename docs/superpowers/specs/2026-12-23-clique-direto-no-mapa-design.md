# Clique direto no mapa

Aprovado pelo Yuri em 23/12/2026. Objetivo: liberar e bloquear áreas com a simplicidade do World Explorer, sem janela na frente do mapa.

## Comportamento
- Direito libera na hora (oculta ou parcial → explorada). Esquerdo bloqueia na hora. Sem confirmação e sem abrir janela. Ficha, nome e notas são preservados.
- Arrastar com o direito continua movendo o mapa e nunca libera a área de partida.
- Área liberada mostra o número fixo (A012) para Mestra e jogadores. Clicar no número abre as notas daquela área, sem bloqueá-la.
- Cobertura da Mestra: 70%. Jogadores: 100%. Área sob o mouse recebe destaque.
- Barra: Liberar/Bloquear (padrão), pincéis Liberar, Parcial e Bloquear, Opacidade, Ficha completa.
- Jogador lê notas públicas e só escreve na área onde o grupo está.

## Decisões de execução
- Shift/Ctrl + clique ou arraste seleciona áreas para edição em grupo na Ficha completa (preserva a função antiga).
- No mapa da Ficha completa, esquerdo seleciona e direito libera, para o direito ter um só significado.
- Cenas existentes guardam a configuração antiga. A migração (schema 3) troca só os valores que ainda são o padrão antigo: 0,22 → 0,7 e "só a selecionada" → "áreas liberadas". Escolhas personalizadas ficam.
- Áreas desativadas ignoram cliques.

## Abordagens
1. Gestos separados + pincéis no módulo atual (**escolhida**): mantém números, fichas e integrações.
2. Alternar com o esquerdo, como o original: não atende ao pedido.
3. Usar o World Explorer junto: dois mapas de exploração para manter em sincronia.
